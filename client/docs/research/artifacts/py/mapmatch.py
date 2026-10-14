import os,sys
rc=sys.argv[1]; files=set(os.listdir(os.path.join(rc,'data/maps')))
n=0;found=0;missing=[]
for line in open(sys.argv[2],encoding='utf-8'):
    i,d,k,md5,l=line.rstrip('\n').split('\t'); n+=1
    name=f"{i}_{d}{'X' if k=='1' else ''}.swf"
    if name in files: found+=1
    else: missing.append(name)
print(n,found,len(missing),missing[:10])
