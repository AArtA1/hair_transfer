# Тест примерки причёсок через Higgsfield MCP (запускается в Claude Code)

**Цель:** до написания какого-либо кода проверить на реальных фото, насколько
правдоподобно модели меняют причёску (лицо сохраняется? волосы реалистичны?),
сравнить Nano Banana Pro и Seedream 4.5 и отобрать рабочие промпты.
Прошедшие тест промпты переносятся в бота как есть.

---

## Шаг 0. Подготовка (руками, 10 минут)

1. Создай папку проекта и положи материал:
   ```
   hair-test/
   ├── HIGGSFIELD_TEST_PLAN.md   ← этот файл
   ├── photos/
   │   ├── person1_front.jpg     ← анфас, обязательный
   │   ├── person1_side.jpg      ← профиль, желательно
   │   ├── person2_front.jpg
   │   └── ...
   ├── references/
   │   ├── ref1.jpg              ← фото желаемой причёски (скрин из Pinterest)
   │   └── ref2.jpg
   └── results/                  ← сюда лягут генерации
   ```
2. Требования к фото: 2–3 разных человека (в идеале разные волосы: короткие,
   густые, кудрявые, залысины), хороший свет, лоб и линия роста волос видны,
   без шапок, от ~1024px по короткой стороне.
3. Открой Claude Code в папке `hair-test/`, проверь, что Higgsfield MCP
   подключён: `claude mcp list`.
4. Скажи Claude Code: **«Прочитай HIGGSFIELD_TEST_PLAN.md и выполни его как
   тест-раннер, начиная с раздела "Инструкция для агента"»**.

Быстрая проба без всего плана (2 минуты): открой Claude Code и напиши
«Возьми photos/person1_front.jpg и через Higgsfield сделай этому человеку
classic low fade, лицо и фон не менять, сохрани в results/». Если результат
впечатлил — гоняй полный тест.

---

## Инструкция для агента (Claude Code, выполняй по шагам)

Ты — тест-раннер. Генерации делай инструментами Higgsfield MCP, передавая
локальные фото как входные изображения (image references). Если инструмент
позволяет выбрать модель — прогони каждую генерацию ДВАЖДЫ:
`Nano Banana Pro` и `Seedream 4.5`. Если выбора нет — используй модель по
умолчанию и зафиксируй в журнале, какая использовалась.

Каждый результат сохраняй в `results/{person}_{style}_{model}.png`.
Веди журнал `results/log.md`: время, модель, промпт, статус (ok / отказ /
ошибка), заметки. При ошибке или отказе модерации — записывай и продолжай,
не останавливай тест.

### Общее правило (добавляй в конец КАЖДОГО промпта)

```
Keep the person's identity absolutely intact: exactly the same face, facial
features and proportions, skin tone and texture, expression, glasses and
accessories, clothing, pose, lighting, shadows and background. Do not
beautify or retouch the face. The result must look like a real, unedited
photograph taken with the same camera: natural hairline with baby hairs,
realistic individual hair strands, correct shadows cast by the hair on the
forehead and ears. Change ONLY the hair on the head.
```

### Блок A — каталожные стрижки по тексту (10 генераций × 2 модели)

Для каждого человека (front-фото) прогони 5 стилей:

1. `low_fade` — "Edit this photo: give the person a classic low taper fade —
   back and sides gradually faded from skin near the neckline up to short
   length, top neatly trimmed (3–4 cm) and lightly styled with a matte finish."
2. `undercut` — "Edit this photo: give the person a classic undercut — sides
   and back clipped very short with a clear disconnection, long top (8–12 cm)
   combed back and styled with light shine."
3. `crop` — "Edit this photo: give the person a textured french crop — short
   faded sides, dense choppy texture on top, short blunt fringe brought
   forward onto the forehead, matte styling."
4. `pompadour` — "Edit this photo: give the person a pompadour — significant
   volume on top swept up and back from the forehead, tapered faded sides,
   styled with medium shine."
5. `buzz` — "Edit this photo: give the person a buzz cut — hair clipped
   uniformly very short (2–3 mm) all over the head, clean sharp edges along
   the hairline."

### Блок B — перенос причёски с референса (2 генерации × 2 модели)

Вход: `person1_front.jpg` + `references/ref1.jpg` (и второй пары аналогично).

```
The FIRST image is the client. The SECOND image is a hairstyle reference.
Apply the hairstyle from the second image — its cut, shape, length, texture,
volume and styling — to the person in the first image, adapting it naturally
to their head shape and hairline. Do NOT transfer the face, skin or anything
else from the reference, only the hairstyle. + [общее правило]
```

### Блок C — борода (2 генерации)

На одном человеке: full beard и heavy stubble. В общем правиле замени
последнюю фразу на "Change ONLY the facial hair, keep the haircut on the
head exactly as it is."

1. "Give the person a full well-groomed beard: dense, evenly trimmed, clean
   sharp cheek and neck lines, connected to the mustache."
2. "Give the person heavy stubble: uniform 2–3 day stubble across jaw, chin
   and upper lip, lightly groomed with a tidy neckline."

### Блок D — консистентность ракурсов (главный тест для прода, 2 генерации)

Вход: `person1_front.jpg` + `person1_side.jpg` вместе.

```
These two images show the SAME person from the front and from the side.
Generate ONE image split into two side-by-side panels: left panel — this
person from the front, right panel — the same person from the side. In BOTH
panels give them the SAME new haircut: a textured french crop with faded
sides. The haircut must be identical in both views: same length on top, same
fade height, same fringe shape. + [общее правило]
```

Смотрим: одна ли это стрижка в двух ракурсах (высота фейда, длина, чёлка).

### Блок E — контрольный лист

Когда все генерации готовы, собери `results/index.html`: сетка сравнения
«оригинал → Nano Banana Pro → Seedream 4.5» по каждому тесту, с подписями
стилей. В конце выведи сводку из log.md: сколько ok, сколько отказов,
среднее время генерации.

---

## Чек-лист оценки (смотришь глазами index.html)

По каждой картинке 5 вопросов, да/нет:

| # | Критерий |
|---|---|
| 1 | Человек узнаваем на 100% (глаза, нос, овал лица не «поплыли») |
| 2 | Волосы реалистичны: живая граница роста, пряди, нет эффекта парика |
| 3 | Тени от волос согласованы с освещением сцены |
| 4 | Фон, одежда, очки/аксессуары не изменились |
| 5 | Стрижка соответствует запрошенной (высота фейда, длина, форма) |

**Порог:** ≥80% генераций проходят все 5 пунктов → качество достаточно для
MVP. Какая модель проходит чаще — ту и ставим в бота по умолчанию.
Блок D дополнительно решает, можно ли обещать клиентам «вид с разных сторон».

## Бюджет теста

~28–32 генерации, списываются кредитами твоей подписки Higgsfield
(на безлимитных тарифах — бесплатно в рамках плана).

## Что дальше

- Лучшие формулировки промптов → в `hairstyles.py` бота (структура 1-в-1).
- Появятся API-ключи (cloud.higgsfield.ai → API Keys) → включаем готовый
  barber-tryon-bot, там тот же пайплайн, только автоматом в Telegram.
- 3–4 лучших и худших результата принеси в чат — докрутим промпты вместе.
