# monta cada plano assim que o render dele acaba
cd /home/claude/cine
ORD=$(python3 -c "from roteiro import *; print(' '.join(p['n'] for p in monta()))")
while true; do
  F=0; for p in $ORD; do [ -s out/s_$p.mp4 ] && continue; F=1
    if [ -e quadros/$p/pronto ]; then nice -n 5 python3 monta1.py $p >> junta.log 2>&1; fi; done
  [ $F = 0 ] && { echo TUDO >> junta.log; break; }; sleep 15
done
