from pathlib import Path
import json,re,shutil,collections
loc=Path('.scratch/foxlight')
t={}
for f in sorted(Path('work/tickets').glob('*.json')):
 for x in json.load(open(f)):
  assert x['key'] not in t
  t[x['key']]=x
def add(key,title,body,deps,stories,refs,checks,question=''):
 t[key]=dict(key=key,title=title,body=body,deps=deps,stories=stories,refs=refs,checks=checks,question=question)
def upd(key,**f): t[key].update(f)
t['01']['checks'][1]='В игровом окне доступны движение, прыжок, удар и звуковое сопровождение.'
upd('06',title='Пройти долину и подтвердить изоляцию демо')
t['06']['refs'].append('Q5')
t['06']['body']+=' Одиночное прохождение не требует подключения второго игрока. Демо и ручной ввод используют одинаковые правила мира.'
t['05']['checks'].append('В одинаковом фрагменте боя зафиксированы время кадра и задержки ввода до и после изменений. Причины заметных пауз разобраны.')
t['11']['checks'][1]='Версия сохранения и изменения участков восстанавливаются независимо от прежнего формата долины. Новые поля дальнейших систем не обязательны для загрузки первой карты.'
t['14']['checks'].append('Сохранены зерно, размер и версия генератора. После повторной загрузки неизменённые участки и изменения игрока остаются на своих местах.')
t['27']['checks'].append('При разборе старой мебели за Енота на проверяемом наборе находок встречаются как обычный результат, так и редкая деталь от «Мусорщика».')
t['42']['checks'].append('По одному рецепту проверено у каждой станции. Нужны верстак, печь, наковальня, лесопилка, ткацкий станок, алхимический стол, кухня, ювелирный стол, стол зачарования и древняя кузница.')
t['42']['body']=t['42']['body'].replace('подходит к подходящей станции','выбирает нужную станцию')
t['45']['deps'].append('43') if 'переков' in str(t['45']) else None
add('55b','Приобрести готовый проект дома','Игрок видит условия приобретения готового чертежа, получает его и переходит к размещению дома. Вопрос о сделке остаётся до обсуждения экономики.',['55','34'],[23],['Q28','G06'],['Выполнение согласованных условий открывает проект для размещения. После перезапуска он остаётся доступен.','Если условий недостаточно, покупка не происходит и ресурсы целы. Повторное подтверждение одной покупки не вызывает второго списания.'],'Где игрок приобретает готовый чертёж и чем за него платит?')
upd('59',body='Контакт с каждой из четырёх жидкостей меняет состояние героя. Игрок видит эффект по шкалам и поведению персонажа.',deps=['21','58'],checks=t['59']['checks'][:2]+['Звёздная роса восполняет недостающую ману до максимума. Контакт при полном запасе не переполняет шкалу.'],refs=['Q13','Q26'])
add('59b','Применить жидкости в кузнице, алхимии и обработке вещей','При сборе жидкостей игрок получает материалы для рецептов и способ изменить свойство найденного предмета.',['59','42','37','61'],[26,36,38],['Q26','G06'],['У кузницы доступен рецепт с лавой, у алхимического стола — с ядовитой жижей. После изготовления списывается нужное количество.','При обработке совместимого предмета звёздной росой видно, как изменилось свойство. Несовместимая вещь остаётся целой.','Если подходящей жидкости мало, остальные материалы сохраняются.'])
bio=['77'+c for c in 'abcdefgh']
add('77i','Сверить состав встреч во всех восьми биомах','Контрольное исследование даёт возможность встретить все 48 обычных видов и увидеть выбранные реакции существ без двойного подсчёта. ',bio+['76b','76c'],[28,45,46],['Q10','Q27','Q36','Q37'],['В каждом биоме проверены шесть разных обычных видов. Всего 48 уникальных видов без мини-боссов, боссов и перекрашенных копий.','Проверены реакции на свет, звук, приближение, препятствия и соседей у видов с соответствующим поведением.','Для четырёх световых реакций указан воспроизводимый маршрут. Один вид не учитывается повторно только из-за смены поведения.'])
t['84a']['deps']+=['77i']+['79'+c for c in 'abcdefghijkl']+['80'+c for c in 'abcdefgh']
t['84a']['checks'].append('В протокол полного исследования входят все восемь биомов, доступные подземелья, мини-боссы и повторные вызовы. Отдельно указано, какие действия считаются завершением маршрута.')
t['84b']['deps']=sorted(set(t)-{'84b'}-{x for v in t.values() for x in v['deps']})
assert len(t)==160
order=[];anc={}
while len(t)>len(order):
 valid=sorted(k for k in set(t)-set(order) if set(t[k]['deps'])<=set(order))
 if not valid: raise Exception({k:set(t[k]['deps'])-set(order) for k in set(t)-set(order)})
 k=valid[0];order.append(k)
 d=t[k]['deps'];prior=set().union(*(anc[i] for i in d));anc[k]=prior|set(d)
 t[k]['deps']=[x for x in d if x not in prior]
assert len(anc['84b'])==len(t)-1
ids={k:str(i).zfill(2) for i,k in enumerate(order,1)}
def slug(s):
 tr=dict(zip('абвгдеёжзийклмнопрстуфхцчшщъыьэюя','a b v g d e yo zh z i y k l m n o p r s t u f h ts ch sh sch - y - e yu ya'.split()))
 return re.sub('[^a-z0-9]+','-',''.join(tr.get(c,c) for c in s.lower())).strip('-')[:62].strip('-')
def details(k):
 x=t[k]; stage=next(i for i,v in enumerate([7,19,31,48,57,67,75,80,82,84],1) if int(k[:2])<=v)
 num=ids[k]
 d=', '.join(sorted((ids[j] for j in x['deps']),key=int)) or 'None (can start immediately)'
 label='needs-info' if x['question'] else 'ready-for-agent'
 fields=[('What to build',x['body'].strip()),('Blocked by',d),('Status',label),('Progress','todo'),('Stage',str(stage)),('Spec',', '.join(x['refs'])+' · Истории '+', '.join(map(str,x['stories']))),('Plan',k)]
 if x['question']:fields.append(('Question',x['question']))
 text='# '+num+': '+x['title']+'\n\n'+''.join('**'+name+':** '+value+'\n\n' for name,value in fields)
 text+='## Критерии приёмки\n\n'+''.join('- [ ] '+q.strip().rstrip('.')+'.\n' for q in x['checks'])
 return num+'-'+slug(x['title'])+'.md',text
assert not list((loc/'issues').glob('*.md'))
for k in order:
 name,text=details(k);(loc/'issues'/name).write_text(text)
shutil.copyfile('outputs/Foxlight-Spec.md',loc/'spec.md')
print(len(t),collections.Counter(x['key'][:2] for x in t.values()))
print('direct deps',sum(len(x['deps']) for x in t.values()),'issues with question',sum(bool(x['question']) for x in t.values()))
print('84b',len(t['84b']['deps']))
print('orig',[(ids[k],k,t[k]['title']) for k in order if not t[k]['deps']])
