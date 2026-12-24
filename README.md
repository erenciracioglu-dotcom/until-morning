# Sabaha Kadar · Until Morning

![Sabaha Kadar](cover.jpg)

## Türkçe

Yıldızlar kim olduklarını unuttu. Hatırlatmak için tek bir gecen var.

Kandilci, altın bir iplikle yıldızdan yıldıza sallanır. Büyük yıldızları yakaladıkça uyuyan bir takımyıldız belirir, tamamlanınca dev bir yıldız hayvanı olarak uyanır. Sana iki armağandan birini seçtirir ve seni sırtında bir sonraki diyara taşır. Altıncı diyarda yıldızları yiyen Sükût bekler. Onu yenersen Simurg uyanır ve sabah olur.

**[Hemen tarayıcıda oyna](https://erenciracioglu-dotcom.github.io/until-morning/)** ya da `Until Morning.html` dosyasını indirip çift tıkla. Kurulum, sunucu ve internet gerekmez. Chrome ile denendi; güncel Edge de aynı motoru kullanır.

| | Fare ve klavye | Oyun kolu | Dokunmatik |
|---|---|---|---|
| Yıldıza tutun (basılı tut) | Sol tuş ya da Boşluk | RT | Büyük düğme |
| Bak, yön ver | Fare (A ve D de döndürür) | Sağ çubuk | Ekranı sürükle |
| Atıl | Sağ tuş, Shift ya da E | A | Kıvılcım |
| Duraklat | Esc ya da P | Start | Üstteki düğme |

- Yukarı savrulurken bırakırsan hızlanırsın.
- Hızlıyken yanarsın. Yanarken gölgeleri kırar, dakika kazanırsın; yavaşken onlar senden dakika çalar.
- Tek kaynağın gecenin saatidir (21.00–06.00). Düşmek geceyi bitirmez, sekiz dakika götürür.
- Bir gece yaklaşık 15–20 dakika sürer.
- Uyanan her hayvan yeni bir pelerin açar. Bir kez sabaha varınca "Bitmeyen gece" açılır. "Bu gecenin göğü" her gün yeni ama herkes için aynı olan bir gecedir.

## English

The stars have forgotten who they were. You have one night to remind them.

You are a lamplighter who swings from star to star on a golden thread. Catch the great stars and a sleeping constellation draws itself, then wakes as a giant beast of stars. It offers you one of two gifts and carries you to the next land. In the sixth land waits the Hush, which ate the stars. Beat it, the Simurgh wakes, and it is morning.

**[Play it in the browser](https://erenciracioglu-dotcom.github.io/until-morning/)**, or download `Until Morning.html` and double-click it. There is nothing to install, no server and no internet needed. Tested in Chrome; current Edge uses the same engine.

| | Mouse and keyboard | Gamepad | Touch |
|---|---|---|---|
| Hold a star | Left button or Space | RT | Large button |
| Look and steer | Mouse (A and D also turn) | Right stick | Drag anywhere |
| Dash | Right button, Shift or E | A | Spark button |
| Pause | Esc or P | Start | Top button |

- Let go while you are rising and you gain speed.
- Fast, you burn: you break shades and win minutes. Slow, they take minutes from you.
- The clock (21:00 to 06:00) is your only resource. Falling never ends the night, it costs eight minutes.
- One night takes about 15 to 20 minutes.
- Every beast you wake unlocks a cloak. Reach the morning once to open the endless night. "Tonight's sky" is one shared night that changes every day.

## How it is made

Every picture and sound is made by code; there are no image, model or audio files. The beasts are skeletons wrapped in an implicit surface and animated by walk, swim and flight cycles. The music is composed live and gains a voice with each beast you wake. `src/sim.js` holds the whole game without graphics, so bots can play it to test the balance.

```
npm install                                 # esbuild and puppeteer-core
node tools/build.mjs                        # src/ -> "Until Morning.html"
node tools/balance.mjs 6 1 night night 0    # bots play six nights
```

`tools/shot.cjs` takes screenshots and runs the input tests; it needs Chrome.

Uses [three.js](https://threejs.org) (MIT, `vendor/LICENSE`) and the Alegreya typeface (SIL Open Font License 1.1, `vendor/fonts/OFL.txt`).
