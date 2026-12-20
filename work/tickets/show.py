import json,sys,glob
for f in sys.argv[1:]:
 try: a=json.load(open('work/tickets/'+f+'.json'))
 except: continue
 for t in a:
  print(t['key'],t['title'],','.join(t['deps']),'/'.join(t['refs']),t['question'])
