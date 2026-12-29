import sys,glob; from PIL import Image,ImageDraw
n,c=sys.argv[1],int(sys.argv[2]); L=sorted(glob.glob(f'/tmp/prev/{n}_*.jpg')); a=Image.open(L[0]); w,h=a.size; r=-(-len(L)//c); o=Image.new('RGB',(w*c,h*r))
for i,f in enumerate(L): im=Image.open(f); ImageDraw.Draw(im).text((4,2),f[-8:-4],fill=(255,255,0)); o.paste(im,((i%c)*w,(i//c)*h))
o.save(f'/tmp/folha_{n}.jpg'); print(o.size)
