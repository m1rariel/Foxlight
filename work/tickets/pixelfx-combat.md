# PixelFX · кандидаты для Foxlight

15 декабря проверены все 22 уникальных идентификатора через node tools/check.mjs из каталога pixelfx. Эффекты остаются вариантами для визуальной пробы. Проверка модуля не гарантирует, что эффект подойдёт конкретному персонажу или таймингу удара.

| Сценарий | Кандидаты для просмотра |
| --- | --- |
| Взмах меча и попадание | `melee/sword-slash`, `impacts/hit-spark`, `moves/sword-combo` |
| Зарядная атака и третий удар комбо (#94) | `moves/sword-combo`, `melee/heavy-cleave`, `melee/sword-slash` |
| Блок/парирование/уклонение (#96) | `impacts/parry`, `holy/divine-shield`, `scifi/force-field` |
| Полёт и разрыв снаряда стрелка (#99) | `projectiles/energy-disc`, `projectiles/laser-bolt`, `projectiles/fireball` |
| Призрачные волки (#25) и отдельный призыв союзника (#102) | `critters/ghost`, `spawn/soul-rise`, `critters/wisp` |
| Барьер и лечение (#103) | `holy/heal-aoe`, `holy/heal`, `nature/healing-bloom` |
| Повышение уровня профессии (#31–33) | `ui/level-up` |
| Блеск редкой добычи по семи редкостям (#39) | `pickups/collect-burst`, `pickups/loot-beam`, `ui/coin-collect` |
| Рост растения и сбор урожая (#59) | `nature/healing-bloom`, `nature/vine-whip`, `nature/root-snare` |
| Добыча и постановка блока сетки (#09) | Отдельный вариант не выбран. Сначала проверить существующий chip на клетке 16×16 |

## Подключение

В [world.js](../../game/world.js) событие добавляет эффект через fx. Настройки и отрисовка находятся в [effects.js](../../game/effects.js). Перед подключением сверить место контакта, длительность и направление с игровым действием. Видимая вспышка не должна сама начислять попадание или ресурс.

В каталоге pixelfx искать через `node tools/list.mjs slash`, смотреть контактный лист через `node tools/render.mjs melee/sword-slash`, проверять через `node tools/check.mjs melee/sword-slash`. Перед созданием своего эффекта прочитать [AUTHORING.md](../../pixelfx/docs/AUTHORING.md).

## Лицензия

Сохранять [лицензию MIT](../../pixelfx/LICENSE) и исходные указания авторства. Copyright (c) 2026 Patch. Copyright (c) 2026 Hugo Duprez. В исходной подборке также отмечен Sprite Fusion.
