from cena1 import *
W,H,SP=(int(x) for x in(sys.argv[1:4] if len(sys.argv)>3 else(800,370,16)))
cenario(aberta=-62,cad=[(UX,12.74,180),(UX,14.20,0),(-3.275,12.94,180),(-3.275,14.16,0)]); mesa()
R=Pessoa('moreno'); sentado(R,12.68,180,incl=14)
f=papel('c4.png',(0,0,0),0,seed=7,on=.006)
R.mao('Left',(.13,-.50,.835),(-.25,-1,.10),(-.75,.10,-.65),(.55,-.05,.55),dobra=(28,32,20),polegar=(4,8,6)); R.mao('Right',(-.21,-.52,.805),(.35,-1,-.03),(.1,0,-1),(-.55,-.1,.5),dobra=(12,18,12))
R.cara(browDown=.35,eyeSquint=.15,mouthPress=.35); R.cabeca((UX+.02,13.36,MZ),.85); R.olha((UX,13.36,MZ)); R.do_repouso(1,34); R.aplica(35); R.aplica(60)
T=Pessoa('branco'); T.lug(-2.93,9.0,180-4)
# passo: perna esquerda a frente
T.hip=np.array([0,0,-.035]); T.rot('Hips',2,0,-5); T.rot('Spine',2,0,4); T.rot('Spine2',1,0,5); T.pes((.10,-.30,.115),(-.10,.27,.17)); T.L['RightFoot']=T.L['RightFoot']@rx(28)
T.mao('Right',(-.29,-.24,.90),(.0,-.75,-.75),(1,0,-.1),(-.55,.35,1.1),dobra=(35,45,30),polegar=(8,14,10)); T.mao('Left',(.33,.10,.83),(.0,-.25,-1),(-1,0,0),(.5,.6,1.1),dobra=(18,25,18))
T.cara(mouthSmile=.55,cheekSquint=.35,browInnerUp=.2,browOuterUp=.25,jawOpen=.12); T.cabeca((UX,12.68,F0+1.35),.9); T.olha((UX,12.68,F0+1.35)); T.do_repouso(1,34); T.aplica(35); T.aplica(60)
for p in(R,T): p.veste_sim(1,60)
s=bpy.context.scene
for q in range(1,61): s.frame_set(q)
# folha na mao esquerda do Ravi, entre polegar e dedos
_,P=R.fk(); c=R.a2w(P['LeftHandIndex2']*.5+P['LeftHandThumb3']*.5); f.location=c+V(-.045,.055,.012); f.rotation_euler=(math.radians(-24),math.radians(6),math.radians(186))
camera((-1.02,15.05,Z+1.55),(-3.35,11.65,Z+1.02),24,(UX,12.7,Z+1.3),4); foto('/tmp/cine_t2.jpg',W,H,SP)
camera((-1.7,14.1,Z+1.35),(UX,13.1,Z+.86),45); foto('/tmp/cine_t2m.jpg',W,H,SP)
bpy.ops.wm.save_as_mainfile(filepath='/tmp/t2.blend')
