// Câmeras de retorno ao gameplay e de troca de personagem.
(() => {
  'use strict';
  const G = window.G, T = G.T, camera = G.camera;
  const V = (x, y, z) => new T.Vector3(x, y, z);
  const clamp = x => Math.max(0, Math.min(1, x));
  const smooth = x => { const k = clamp(x); return k * k * (3 - 2 * k); };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const screen = document.createElement('div');
  screen.className = 'historia-vento';
  document.body.appendChild(screen);
  const style = document.createElement('style');
  style.textContent = `
    body.historia-final #hud, body.historia-final #hOb, body.historia-final #msg,
    body.historia-final #cbX, body.historia-final #cbWeap, body.historia-final .cbB,
    body.historia-final #painel, body.historia-final #phone { visibility:hidden !important }
    .historia-vento { position:fixed; inset:0; z-index:59; pointer-events:none; opacity:0;
      background:radial-gradient(ellipse at center, transparent 40%, #80cce757 100%) }
    .historia-resultado { position:fixed; z-index:60; left:max(5vw, env(safe-area-inset-left));
      top:50%; transform:translateY(-50%); width:min(440px,86vw); max-height:90vh;
      box-sizing:border-box; padding:clamp(14px,3vw,28px); color:#fff7e5; pointer-events:none;
      background:linear-gradient(105deg,#171e26f5,#202735e8); border-left:4px solid #f2bd62;
      border-radius:0 10px 10px 0; box-shadow:0 12px 32px #0007;
      font:600 clamp(13px,2.2vw,18px) "Barlow Condensed",sans-serif;
      transition:opacity .35s }
    .historia-resultado small { color:#ffcf7b; letter-spacing:.18em }
    .historia-resultado h2 { font:400 clamp(30px,6vw,66px) Anton,sans-serif; line-height:1; margin:.18em 0 .35em }
    .historia-resultado dl { display:flex; flex-wrap:wrap; gap:.5em 1.6em; margin:0 0 .65em }
    .historia-resultado dt { color:#e4dccc; font-size:.9em }
    .historia-resultado dd { margin:0; font-size:1.22em }
    .historia-resultado ul { padding:0; margin:.2em 0 0; list-style:none }
    .historia-resultado li::before { content:'✓'; color:#ffcf7b; margin-right:.5em }
    @media(max-height:390px) { .historia-resultado { padding:10px 16px } .historia-resultado h2 {font-size:32px} }
  `;
  document.head.appendChild(style);

  const filter = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  filter.setAttribute('aria-hidden', 'true');
  filter.style.cssText = 'position:absolute;width:0;height:0;pointer-events:none';
  filter.innerHTML = '<filter id="historia-direcao" x="-5%" width="110%"><feGaussianBlur stdDeviation="0 0" edgeMode="duplicate"/></filter>';
  document.body.appendChild(filter);
  const blur = filter.querySelector('feGaussianBlur');
  let originalFilter, originalTransform;
  function motion(amount, lateral) {
    if (reduced.matches) return;
    const canvas = G.renderer.domElement;
    if (originalFilter === undefined) {
      originalFilter = canvas.style.filter;
      originalTransform = canvas.style.transform;
    }
    const k = clamp(amount);
    blur.setAttribute('stdDeviation', lateral ? `${(15 * k).toFixed(2)} ${(1.5 * k).toFixed(2)}` : `${(1.2 * k).toFixed(2)} ${(2.8 * k).toFixed(2)}`);
    canvas.style.filter = `url(#historia-direcao) saturate(${1 - .17 * k}) hue-rotate(${7 * k}deg)`;
    canvas.style.transform = lateral
      ? `perspective(700px) rotateY(${1.3 * k}deg) scale(${1 + .04 * k})`
      : `scale(${1 + .035 * k})`;
    screen.style.opacity = .65 * k;
  }
  function clearMotion() {
    if (originalFilter === undefined) return;
    G.renderer.domElement.style.filter = originalFilter;
    G.renderer.domElement.style.transform = originalTransform;
    originalFilter = originalTransform = undefined;
    screen.style.opacity = 0;
  }

  // Uma rajada original, roteada pelo volume de efeitos do próprio jogo.
  function wind(duration, level) {
    const ac = G.AC;
    if (!ac || !G.sfxOut) return () => {};
    const source = ac.createBufferSource();
    source.buffer = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const data = source.buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = 2 * Math.random() - 1;
    source.loop = true;
    const band = ac.createBiquadFilter(), gain = ac.createGain(), now = ac.currentTime;
    band.type = 'bandpass';
    band.Q.value = .52;
    band.frequency.setValueAtTime(380, now);
    band.frequency.exponentialRampToValueAtTime(1450, now + duration * .38);
    band.frequency.exponentialRampToValueAtTime(430, now + duration);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(level, now + .22 * duration);
    gain.gain.linearRampToValueAtTime(level * .7, now + .63 * duration);
    gain.gain.linearRampToValueAtTime(0, now + duration);
    source.connect(band); band.connect(gain); gain.connect(G.sfxOut);
    source.onended = () => { source.disconnect(); band.disconnect(); gain.disconnect(); };
    source.start(); source.stop(now + duration);
    return () => source.stop();
  }

  const vector = V();
  const localOrigin = V(), localDirection = V(), hit = V(), ray = new T.Ray(), box = new T.Box3();
  function clearance(from, to, subject) {
    let k = G.rayCols(from.x, from.y, from.z, to.x, to.y, to.z);
    const distance = vector.copy(to).sub(from).length();
    if (distance < .001) return k;
    vector.divideScalar(distance);
    for (const car of G.Veh.list) {
      if (car === subject || car.hidden || Math.abs(car.x - from.x) > distance + 6 || Math.abs(car.z - from.z) > distance + 6) continue;
      const c = Math.cos(car.h), s = Math.sin(car.h), x = from.x - car.x, z = from.z - car.z;
      localOrigin.set(x*c-z*s, from.y-car.y, x*s+z*c);
      localDirection.set(vector.x*c-vector.z*s, vector.y, vector.x*s+vector.z*c);
      ray.set(localOrigin, localDirection);
      const w = (car.hw || 1) + .22, l = (car.hl || 2.4) + .22;
      box.min.set(-w, -.2, -l);
      box.max.set(w, (car.bbox?.[4] || 1.65) + .23, l);
      if (box.containsPoint(localOrigin)) continue;
      if (ray.intersectBox(box, hit)) k = Math.min(k, hit.distanceTo(localOrigin) / distance);
    }
    return k;
  }

  function shot(eye, target, fov, subject) {
    const k = clearance(target, eye, subject);
    if (k < 1) eye.lerp(target, 1 - Math.max(.04, k - .18 / eye.distanceTo(target)));
    const floor = G.ground(eye.x, eye.z) + .3;
    eye.y = Math.max(eye.y, floor);
    camera.position.copy(eye);
    camera.lookAt(target);
    if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
  }
  function tween(duration, frame) {
    const original = G.camOverride;
    return new Promise((resolve, reject) => {
      let time = 0;
      const update = dt => {
        time = Math.min(duration, time + dt);
        try { frame(time); } catch (e) {
          G.camOverride = original;
          reject(e);
          return true;
        }
        if (time >= duration) { G.camOverride = original; resolve(); }
        return true;
      };
      G.camOverride = update;
    });
  }

  function trailing(o) {
    return V(o.x - Math.sin(o.h)*4, o.y + 1.8, o.z - Math.cos(o.h)*4);
  }
  function point(o, height) { return V(o.x, o.y + height, o.z); }
  function view() { return { eye: camera.position.clone(), rotation: camera.quaternion.clone(), fov: camera.fov }; }
  function apply(v) {
    camera.position.copy(v.eye);
    camera.quaternion.copy(v.rotation);
    camera.fov = v.fov;
    camera.updateProjectionMatrix();
  }
  function gameplayView() {
    const current = view(), override = G.camOverride;
    try {
      G.camOverride = null;
      G.cam.init = 0;
      G.camStep(0);
      return view();
    } finally {
      G.camOverride = override;
      apply(current);
    }
  }

  async function aerial(from, destination, { arrive, landingEye = trailing(destination), landingTarget = point(destination, 1.15) } = {}) {
    const source = point(from, 1.15), end = landingEye.clone();
    const start = trailing(from);
    const distance = clearance(source, start, from);
    if (distance < 1) start.lerp(source, 1 - Math.max(.12,distance - .1));
    const back = start.clone().sub(source).setY(0).normalize();
    const street = Math.max(from.y, destination.y);
    const path = end.clone().sub(start);
    let high = street + 195;
    for (let i = 0; i <= 12; i++) {
      const k = i/12;
      high = Math.max(high, G.ground(start.x + k*path.x, start.z + k*path.z) + 105);
    }
    const up = start.clone().setY(high);
    const over = end.clone().setY(high);
    // Use the same slope on each side of a keyframe, without overshooting.
    const altitude = (time, stages) => {
      const i = stages.findIndex(stage => time <= stage[0]);
      if (i === 0) return stages[0][1];
      if (i < 0) return stages.at(-1)[1];
      const [a,x] = stages[i-1], [b,y] = stages[i], span = b-a;
      const slope = j => (stages[j][1] - stages[j-1][1]) / (stages[j][0] - stages[j-1][0]);
      const tangent = j => j === 0 || j === stages.length-1 ? 0 : 2 / (1/slope(j) + 1/slope(j+1));
      const k = clamp((time-a)/span);
      return x + (y-x)*smooth(k) + span*k*(1-k)*(tangent(i-1)*(1-k) - tangent(i)*k);
    };
    const heading = Math.atan2(path.x, path.z);
    const startYaw = Math.atan2(source.x-start.x, source.z-start.z);
    const endYaw = Math.atan2(landingTarget.x-end.x, landingTarget.z-end.z);
    const endDistance = Math.hypot(landingTarget.x-end.x, landingTarget.z-end.z);
    const facing = (eye, yaw, distance, y, target) => target.set(
      eye.x + Math.sin(yaw)*distance, y, eye.z + Math.cos(yaw)*distance
    );
    const lift = [[0,start.y],[.6,from.y+8],[1.5,from.y+40],[2.5,high]];
    const drop = [[5,high],[5.8,destination.y+54],[6.45,destination.y+11],[7,end.y]];
    let stopWind, moved = false, ready = false;
    const eye = V(), aim = V(), lastEye = start.clone();
    try {
      await tween(7, t => {
        if (!ready && t >= .65) ready = !G.World.prefetch || G.World.prefetch(destination.x, destination.z);
        if (t <= 2.5) {
          eye.copy(start).addScaledVector(back, 3*Math.sin(Math.PI*t/2.5)).setY(altitude(t,lift));
          const k = smooth((t-.65)/1.85);
          const yaw = startYaw + G.angD(startYaw,heading)*k;
          facing(eye,yaw,T.MathUtils.lerp(4,112,k),source.y,aim);
        } else if (t <= 5) {
          const k = smooth((t-2.5)/2.5);
          eye.lerpVectors(up,over,k);
          facing(eye,heading,112,T.MathUtils.lerp(source.y,landingTarget.y,k),aim);
          if (!stopWind) stopWind = wind(2.6,.23);
          if (!moved && k >= .5) { moved = true; arrive?.(); }
          motion(Math.sin(Math.PI*k)*.58, false);
        } else {
          clearMotion();
          eye.copy(end).setY(altitude(t,drop));
          const k = smooth((t-5)/1.98);
          const yaw = heading + G.angD(heading,endYaw)*k;
          facing(eye,yaw,T.MathUtils.lerp(112,endDistance,k),landingTarget.y,aim);
        }
        // Buildings may hide the ground from the air. Only constrain the camera's
        // movement near street level, keeping the city visible at altitude.
        if (t < .75 || t > 6.42) {
          const k = clearance(lastEye, eye, t < .75 ? from : undefined);
          if (k < 1) eye.lerp(lastEye, 1 - k * .92);
        }
        camera.position.copy(eye);
        camera.lookAt(aim);
        if (camera.fov !== 58) { camera.fov = 58; camera.updateProjectionMatrix(); }
        lastEye.copy(eye);
      });
    } finally { stopWind?.(); clearMotion(); }
  }

  async function nearby(destination, subject) {
    const start = view();
    const delta = destination.eye.clone().sub(start.eye);
    const blocked = clearance(start.eye, destination.eye) < 1;
    const left = delta.clone().normalize();
    const before = start.eye.clone().addScaledVector(left, .6);
    const after = destination.eye.clone().addScaledVector(left, -.68);
    const stop = wind(.68, .38);
    try {
      await tween(.68, t => {
        const k = smooth(t / .68);
        const intensity = Math.sin(Math.PI * clamp((t-.04)/.58));
        if (blocked) {
          if (t < .33) {
            apply(start);
            if (clearance(start.eye, before) === 1) camera.position.lerp(before, smooth(t/.33));
          } else {
            apply(destination);
            if (clearance(destination.eye, after, subject) === 1) camera.position.lerp(after, 1-smooth((t-.33)/.35));
          }
        } else {
          camera.position.lerpVectors(start.eye,destination.eye,k);
          camera.quaternion.slerpQuaternions(start.rotation,destination.rotation,k);
          camera.fov = T.MathUtils.lerp(start.fov,destination.fov,k);
          camera.updateProjectionMatrix();
        }
        motion(intensity, true);
      });
    } finally { stop(); clearMotion(); }
  }

  G.TransicaoHistoria = {
    shot, view, gameplayView, aerial, clearMotion, clearance,
    async troca({ origem, personagem, destino, mover }) {
      const previous = G.camOverride;
      try {
        if (Math.hypot(origem.x-personagem.x,origem.z-personagem.z) > 90) {
          await aerial(origem, personagem, { arrive: mover, landingEye: destino.eye });
          apply(destino);
        } else {
          mover?.();
          await nearby(destino, personagem);
        }
      } finally { G.camOverride = previous; }
    },
    resultado({cash, xp, seconds, objectives, title = 'O MALOTE'}) {
      const el = document.createElement('section');
      el.className = 'historia-resultado';
      el.setAttribute('aria-label','Missão concluída');
      el.innerHTML = '<small>MISSÃO CONCLUÍDA</small><h2></h2><dl></dl><b>Objetivos concluídos</b><ul></ul>';
      el.querySelector('h2').textContent = title;
      const stats = el.querySelector('dl');
      function stat(label,value){
        const box=document.createElement('div'), term=document.createElement('dt'), data=document.createElement('dd');
        term.textContent=label;data.textContent=value;box.append(term,data);stats.append(box);
      }
      if(cash!=null)stat('Recompensa','$'+cash);
      if(xp!=null)stat('Experiência','+'+xp+' XP');
      if(seconds!=null){
        const time=Math.floor(seconds);
        stat('Tempo',Math.floor(time/60)+':'+String(time%60).padStart(2,'0'));
      }
      stats.hidden=!stats.firstChild;
      for (const objective of objectives) {
        const item = document.createElement('li');
        item.textContent = objective;
        el.querySelector('ul').appendChild(item);
      }
      document.body.appendChild(el);
      return el;
    }
  };
})();
