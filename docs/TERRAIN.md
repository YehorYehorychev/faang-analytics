# Terrain · Рельеф · Рельєф

[English](../README.md) · [Русский](../README.ru.md) · [Українська](../README.uk.md)

## Sources · Источники · Джерела

- [Awpy navigation](https://awpy.readthedocs.io/en/latest/nav.html) · [Awpy data 2000952](https://github.com/pnxenopoulos/awpy-data/releases/tag/2000952)
- [CS Demo Manager map guide](https://cs-demo-manager.com/docs/guides/maps) · [CS2 calibration reference](https://github.com/akiver/cs-demo-manager/blob/b46fe0d8879a07210359df47756e4ce99644187d/src/node/database/maps/default-maps.mts) · [Radar references](https://github.com/akiver/cs-demo-manager/tree/main/static/images/maps/cs2/radars)
- [setpos.gg community diagrams](../public/maps/NOTICE.txt) · [Rendering](../src/replay/terrain.ts) · [Projection](../src/replay/map.ts) · [Generator](../tools/terrain.py)

### English

The offline generator samples navigation height on a 1024 × 1024 grid. It estimates edge clearance, groups elevation quantiles, marks stacked surfaces and projects named volumes. These contours cannot establish exact collisions, sightlines or plant boundaries. Stairs, roofs, props, ladders and changed map versions may disagree with the recording. No player tracks or radar images are inputs. The diagrams from setpos.gg remain optional. A read failure falls back to a diagram or an explicitly approximate silhouette of observed positions.

The terrain build is fixed independently of the match date. The runner checks calibration and floor splits before drawing. The recorded coordinates are never moved to fit. The replay supplies site centers where available. A click considers nearby recorded callouts first, then candidate contours. Visit counts use the recording throughout. A round can count in several zones. Comparisons use the same viewport and scale for both matches.

### Русский

Генератор измеряет высоты навигационной сетки в разрешении 1024 × 1024, оценивает отступ по краям, выделяет диапазоны высот, пересечения уровней и именованные зоны. Эти контуры не позволяют точно определить коллизии, видимость или границы установки. Возможны расхождения на лестницах, крышах, мелких объектах и между версиями карт. В расчёте нет траекторий игроков или картинок радара. Можно включить схему setpos.gg. При ошибке загрузки остаётся схема или приближённый силуэт посещённых областей с пояснением.

Версия рельефа фиксирована независимо от даты матча. Просмотрщик сверяет калибровку и высоты этажей. Координаты игроков остаются исходными. Если в записи есть центры A и B, метки берутся оттуда. При клике сначала проверяются ближайшие замеры, затем контуры зон. Доли раундов всегда считаются по записи. Раунд может попасть в несколько зон. Обе игры сравниваются в одной проекции и масштабе.

### Українська

Генератор вимірює висоти навігаційної сітки з роздільністю 1024 × 1024, оцінює відступ на краях, виділяє діапазони висот, перетини рівнів та іменовані зони. Ці контури не дають змоги точно визначити колізії, видимість або межі встановлення. Можливі розбіжності на сходах, дахах, дрібних об’єктах та між версіями мап. У розрахунку немає траєкторій гравців чи зображень радара. Можна ввімкнути схему setpos.gg. Якщо завантаження не вдається, залишається схема або приблизний силует відвіданих ділянок із поясненням.

Версія рельєфу фіксована незалежно від дати матчу. Переглядач перевіряє калібрування та висоти поверхів. Координати гравців залишаються початковими. Якщо запис містить центри A та B, позначки беруться звідти. Після кліку спершу перевіряються найближчі виміри, потім контури зон. Частки раундів завжди обчислюються за записом. Раунд може потрапити до кількох зон. Обидві гри порівнюються в одній проєкції та масштабі.

## Rebuild · Пересборка · Повторна збірка

Python 3.11 · Awpy 3.7.0 · NumPy 2.4.6 · SciPy 1.17.1 · scikit-image 0.26.0

| Input · Вход · Вхід | Release · Выпуск · Випуск |
| --- | --- |
| `callouts.json`, `map_data.json`, `navs.zip` | [2000952](https://github.com/pnxenopoulos/awpy-data/releases/tag/2000952) |

```sh
python3 tools/terrain.py /path/to/release-2000952
npm run check
npx playwright test tests/e2e/terrain.spec.ts
```

`x = (worldX − posX) / scale` · `y = (posY − worldY) / scale`

| Map · Карта · Мапа | Lower · Нижний · Нижній |
| --- | --- |
| Nuke | z < −495 |
| Train | z < −50 |
| Vertigo | z < 11700 |

Local imports · Локальный импорт · Локальний імпорт
PNG / WebP · 512–4096 px · 1∶1 · ≤ 10 MiB / file · ≤ 32 Mi pixels / tab

The MIT license covers project code. Third-party data and trademarks retain their respective terms.
MIT распространяется на код проекта. Для сторонних данных и товарных знаков действуют условия правообладателей.
MIT поширюється на код проєкту. Для сторонніх даних і торговельних марок діють умови правовласників.
