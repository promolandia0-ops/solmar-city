cd /home/claude/cine; pgrep -f "bash tudo.sh" >/dev/null || (setsid nohup bash tudo.sh > /dev/null 2>&1 < /dev/null &); echo rodando
