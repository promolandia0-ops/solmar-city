import json,sys,subprocess,os
j=json.load(open(sys.argv[1])); nomes=dict(LbwQkzKNYH6IsV5kxIRK='amb',w9953w0rMKaUN6B2RprI='passos',HlxvQ6Vzm6tViGuwpbkT='cadeira',BqCkVZWDQwGEfT1F6D8H='chaves',b7GG7HP2AJawoSISfTIK='papel',o18oNHBFQBj0uSMG48LT='porta',rBACZL49GO4g1uBpJsFq='musica0',YarGQ1IbUD2wfzL6NLSd='musica')
for g in j['generation_links']:
    n=nomes.get(g['generation_id']); 
    if not n or os.path.exists(n+'.mp3'): continue
    for u in (g.get('download_url'),g.get('fallback_download_url')):
        if u and subprocess.call(['curl','-sSfL','-o',n+'.mp3',u])==0: break
