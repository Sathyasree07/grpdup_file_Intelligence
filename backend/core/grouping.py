def build_families(records, pairs):
    parent = {r['path']: r['path'] for r in records}
    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]; x = parent[x]
        return x
    def union(a, b):
        if a in parent and b in parent:
            ra, rb = find(a), find(b)
            if ra != rb: parent[rb] = ra
    for p in pairs: union(p['a'], p['b'])
    groups = {}
    for path in parent: groups.setdefault(find(path), []).append(path)
    result = []
    for idx, paths in enumerate(groups.values(), 1):
        if len(paths) < 2: continue
        rels = [p['relation'] for p in pairs if p['a'] in paths and p['b'] in paths]
        relation = 'exact' if rels and all(x == 'exact' for x in rels) else ('filename_only' if all(x == 'filename_only' for x in rels) else 'mixed_or_similar')
        result.append({'id': idx, 'relation': relation, 'files': paths})
    return result
