from cena import *; from ual import *
s=novo(); w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[1].default_value=1
luz('SUN',(0,0,5),(1,2,0),3); p=Pessoa('branco',z=0); rt=Retarget(p); caixa('ch',(0,0,-.05),(8,8,.1),mat('c',(.3,.3,.3)))
for n in('cabelo','raspa'): p.o[n].hide_render=True
from PIL import Image
im=[]
for c,ts in(('Walk_Loop',(0,.33,.66,1.0)),('Walk_Formal_Loop',(0,.33,.66,1.)),('Sitting_Enter',(0,.4,.8,1.3)),('Sitting_Talking_Loop',(0,.8,1.6,2.4)),('Sitting_Exit',(0,.3,.6,1.03)),('PickUp_Table',(0,.3,.5,.8)),('Interact',(0,.5,1,1.5)),('Idle_Talking_Loop',(0,.8,1.6,2.4))):
    for t in ts: q=rt.pose(c,t); p.L.update(q['L']); p.hip=q['hip']; p.aplica(); print(c,t,q['hip'].round(2)); camera((-2.4,-3.2,1.3),(0,0,.95),50); foto('/tmp/u.jpg',260,320,3); im.append(Image.open('/tmp/u.jpg').copy())
o=Image.new('RGB',(260*8,320*4)); [o.paste(q,((i%8)*260,(i//8)*320)) for i,q in enumerate(im)]; o.save('/tmp/cine_ual.jpg')
