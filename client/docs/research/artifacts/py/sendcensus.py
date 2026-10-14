import os, re, sys, collections
root = sys.argv[1]
pat = re.compile(r'(?:\.send\(\s*(?:[A-Za-z_.()]+\s*,\s*)?|String\s+packet\s*=\s*|new StringBuilder\(|packet\.append\(|str\.append\(|\.write\(|SocketManager\.send\([^,]+,\s*)"([A-Za-zÑ][A-Za-z0-9|+\-~;#!:%$^*?@.]{0,6})')
res = collections.defaultdict(list)
for dp, dn, fn in os.walk(root):
    for f in fn:
        if not f.endswith('.java'):
            continue
        p = os.path.join(dp, f)
        rel = os.path.relpath(p, root).replace(os.sep, '/')
        lines = open(p, encoding='utf-8', errors='replace').read().split('\n')
        for i, l in enumerate(lines, 1):
            s = l.strip()
            if s.startswith('//') or s.startswith('*'):
                continue
            for m in pat.finditer(l):
                res[m.group(1)].append(f"{rel}:{i}")
out = open(sys.argv[2], 'w', encoding='utf-8')
for k in sorted(res):
    v = res[k]
    out.write(f"{k}\t{len(v)}\t{' '.join(v[:3])}\n")
out.close()
print(len(res))
