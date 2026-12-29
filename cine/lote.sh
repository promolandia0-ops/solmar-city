cd /home/claude/cine; for t in $1; do python3 tomadas.py $t 1600 740 40 /home/claude/cine/out/ 2>&1 | grep -E "FOTO|Error|  File.*cine" | grep -v CUEW; done >> out/log.txt; echo FEITO >> out/log.txt
