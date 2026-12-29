# falas, tempos e planos da cutscene 1. Depois das vozes, tempos.json substitui as duracoes estimadas.
import json,os,re
F=[ # id, quem, texto, pausa antes (s)
('01','T','Bom dia, milionário.',0),('02','R','Se for pra pedir dinheiro, pode voltar de onde veio.',.35),('03','T','Nossa, nem um café primeiro?',.40),
('04','R','Tem café. Dinheiro é que não tem.',0),('05','T','Então hoje é seu dia de sorte.',0),('06','R','Foi isso que você falou da última vez.',.45),
('07','T','Lembra do Dênis? Aquele que trabalhava comigo no lava-rápido?',.35),('08','R','O que sumiu devendo todo mundo?',.40),('09','T','É. Agora ele tá trabalhando pra um pessoal lá da orla.',.45),('10','R','A conversa começou ótima.',.40),
('11','T','Escuta, caramba. Ele precisa de dois caras pra fazer umas entregas hoje. Paga bem.',.30),('12','R','Entrega de quê?',.45),('13','T','Sei lá, irmão. Encomendas. Ele disse que explica quando a gente chegar.',.40),('14','R','E quanto?',.45),('15','T','Trezentos pra cada um.',.50),
('16','R','Seiscentos reais por uma entrega? E você não achou isso estranho?',.55),('17','T','Eu achei foi estranho você estar recusando dinheiro com essa pilha de contas aí.',.40),
('18','R','Não tô recusando dinheiro. Tô tentando não arrumar outro problema. Quem resolve depois sou eu.',0),('19','T','Eu sei.',.9),('20','R','Sabe mesmo?',.45),('21','T','Sei, pô. Você acha que eu gosto de ficar vendo você se matar de trabalhar? Eu também quero ajudar.',.45),('22','R','Então me ajuda sem fazer besteira.',.55),
('23','T','Tá bom. A gente chega lá, conversa com o cara. Se tiver alguma coisa errada, nós dois vamos embora.',.45),('24','R','Você promete?',.50),('25','T','Prometo.',.60),
('26','R','Tá. Mas eu dirijo.',0),('27','T','Ah, não. Até parece que eu dirijo mal.',.30),('28','R','Você estacionou meu carro dentro de um canteiro.',.35),('29','T','Aquilo foi uma questão de interpretação da vaga.',.35),('30','R','Bora logo, antes que eu mude de ideia.',.45)]
TX={a:(b,c) for a,b,c,_ in F}
def est(t): return .30+len(t)/14.8+.22*len(re.findall(r'[.?!](?=\s)',t))+.10*t.count(',')
DUR={a:est(c) for a,b,c,_ in F}
P_='/home/claude/cine/tempos.json'
if os.path.exists(P_): DUR.update(json.load(open(P_)))
PA={a:p for a,_,_,p in F}
# planos: nome, camera, falas, tempo antes da 1a fala, tempo depois da ultima
PL=[('p01','W',['01','02','03'],2.6,.5),('p02','K',[],1.7,0),('p03','B',['04'],.45,.45),('p04','A',['05'],2.7,.35),('p05','B',['06'],.25,.30),
('p06','A',['07'],.15,.25),('p07','B',['08'],.25,.25),('p08','A',['09'],.25,.20),('p09','B',['10'],.30,.45),('p10','A',['11'],.15,.20),('p10b','B',['12'],.20,.20),('p10c','A',['13'],.20,.20),('p10d','B',['14'],.30,.15),('p10e','A',['15'],.35,.45),('p11','B',['16'],.35,.30),('p12','A',['17'],.15,.05),
('p13','N',[],2.3,0),('p14','C',['18'],.30,.45),('p15','D',['19'],.75,.35),('p16','C',['20'],.20,.25),('p17','D',['21'],.25,.30),('p18','C',['22'],.35,.30),('p19','D',['23'],.25,.25),('p20','C',['24'],.30,.30),('p21','D',['25'],.45,.75),
('p22','L',['26','27','28','29','30'],3.4,1.0),('p23','S',[],5.0,0)]
def monta():
    t=0; out=[]
    for n,c,L,a,b in PL:
        t0=t; u=t+a; f=[]
        for i,l in enumerate(L):
            if i: u+=PA[l]
            f.append((l,u-t0,DUR[l])); u+=DUR[l]
        t=u+b; out.append(dict(n=n,cam=c,t0=t0,d=t-t0,falas=f))
    return out
if __name__=='__main__':
    for p in monta(): print(p['n'],p['cam'],round(p['t0'],2),round(p['d'],2),[(a,round(b,2),round(c,2)) for a,b,c in p['falas']])
