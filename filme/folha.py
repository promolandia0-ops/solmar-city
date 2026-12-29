import sys
from PIL import Image,ImageDraw
L=sys.argv[1:]
S=Image.new('RGB',(1500,347*((len(L)+1)//2)))
for i,p in enumerate(L):
  im=Image.open('/home/claude/filme/v/'+p+'.jpg').resize((750,347)); ImageDraw.Draw(im).text((8,8),p,fill='yellow'); S.paste(im,((i%2)*750,(i//2)*347))
S.save('/tmp/m.jpg')
