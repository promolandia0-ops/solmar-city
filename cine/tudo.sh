cd /home/claude/cine
for r in 1 2; do for p in p05 p06 p07 p08 p09 p10 p10b p10c p10d p10e p11 p12 p14 p15 p16 p17 p18 p19 p20 p21 p13 p03; do python3 render1.py $p >> render.log 2>&1; done; while [ ! -f segue ]; do sleep 5; done; for p in p04 p02 p23 p22 p01; do SPF=4 python3 render1.py $p >> render.log 2>&1; done; done; echo FIM >> render.log
