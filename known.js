// Homes whose real look is known from drone videos and photos of Khokana (2025-26 reels by LN Dangol and Govinda Maharjan,
// used as visual reference only). Key: number of the home in data.js. Everything not listed here is an estimate.
//   floors, paint: wall colour [r, g, b], trad: old style with timber windows, roof: true sloped / false flat,
//   tile or tin: roof colour, box: straighten the outline, gone: replaced by a model in landmarks.js
const KNOWN = (() => {
  const CLAY = [150, 104, 86], MOSS = [122, 104, 72], RUST = [142, 62, 50], PINK = [222, 104, 104], BLUE = [42, 120, 190], WHITE = [226, 222, 212], GREY = [168, 166, 160], CREAM = [222, 204, 170], RED = [150, 58, 46], BRICK = [172, 120, 102];
  return {
    102401: {gone: true}, 101855: {gone: true}, 108659: {gone: true}, 105929: {gone: true}, 124122: {gone: true}, 103171: {gone: true}, // temple, courtyard house, house by the pond
    115386: {floors: 1, box: true, roof: true, tile: MOSS, trad: true}, 119327: {floors: 2, roof: true, tin: RUST}, 126705: {floors: 2, roof: false, paint: BRICK}, 121084: {floors: 3, roof: false, paint: BRICK}, 127132: {floors: 2, roof: false, paint: GREY},
    123597: {floors: 1, roof: true, tin: BLUE}, 112208: {floors: 5, roof: false, paint: WHITE}, 114609: {floors: 4, roof: false, paint: GREY}, 116989: {floors: 4, roof: false, paint: BRICK}, 113972: {floors: 4, roof: false, paint: WHITE}, 114154: {floors: 5, roof: false, paint: CREAM}, 123170: {floors: 3, roof: false, paint: BRICK},
    109156: {floors: 3, box: true, roof: true, tile: MOSS, trad: true, paint: RED}, 108554: {floors: 3, roof: false, paint: BRICK}, 108685: {floors: 3, roof: false, paint: BRICK}, 126264: {floors: 3, roof: false, paint: BRICK}, 106307: {floors: 4, roof: false, paint: BRICK}, 106438: {floors: 4, roof: false, paint: BRICK},
    108638: {floors: 3, roof: true, tile: CLAY, trad: true, paint: RED}, 108769: {floors: 4, roof: false, paint: BRICK}, 124626: {floors: 4, roof: false, paint: CREAM},
    116751: {floors: 3, roof: true, tin: PINK, paint: [176, 196, 204]}, 119390: {floors: 3, roof: false, paint: GREY}, 115015: {floors: 2, roof: false, paint: BRICK}, 119502: {floors: 3, roof: true, tin: PINK, paint: WHITE}, 113559: {floors: 3, roof: false, paint: BRICK},
    116562: {floors: 2, roof: false, paint: GREY}, 114761: {floors: 3, roof: false, paint: CREAM}, 115715: {floors: 3, roof: false, paint: BRICK}, 122218: {floors: 2, roof: true, tin: [170, 176, 180]}, 111308: {floors: 3, roof: false, paint: CREAM}, 119586: {floors: 3, roof: false, paint: GREY}
  };
})();

// Roofs read by eye from a top-down screenshot of the 2019 3D drone scan (Airlift Technology on Sketchfab, no licence:
// only these facts were noted, nothing copied). g: rice drying on a flat roof, c: bare concrete, t: tin sheet, l: clay tiles, b: also a blue sheet.
// Houses already described from the 2024-25 videos and Street View keep that description.
(() => {
  const SCAN = {100917: 't', 101048: 'gb', 101167: 'gb', 101298: 't', 101429: 't', 108923: 'c', 108799: 't', 108967: 'g', 109098: 'g', 111184: 'c', 115505: 'c', 115743: 'g', 117836: 'c', 117885: 't', 118172: 'g', 118501: 'g', 118928: 'g', 119089: 'c', 119334: 'g', 119432: 'c', 119607: 'g', 119950: 'c', 120503: 'g', 121343: 'g', 121497: 'g', 121686: 'c', 122302: 'c', 123583: 'g', 124941: 'c', 128364: 'g', 452527057: 'g', 103752: 'c', 103883: 'c', 104014: 'c', 105570: 'c', 105754: 't', 105885: 'c', 105922: 'l', 106727: 't', 106858: 'cb', 107483: 'c', 107614: 'cb', 107679: 'l', 107810: 'l', 109212: 'c', 112096: 'c', 112227: 'c', 113489: 'l', 114847: 'c', 115183: 'c', 115288: 'g', 116702: 'g', 116800: 'c', 119894: 'c', 120314: 'c', 121161: 'c', 121210: 'g', 124115: 'g', 106622: 'c', 107154: 'c', 108708: 't', 108839: 't', 112327: 'g', 113055: 'g', 113734: 'c', 114378: 't', 114763: 'gb', 116436: 'c', 116674: 'c', 116681: 'g', 118522: 'g', 118690: 'g', 119159: 'cb', 119166: 'g', 120062: 'g', 121028: 'c', 123191: 'c', 125305: 'l', 126110: 'g', 126649: 'c', 127272: 'g', 452533027: 'g', 105887: 't', 106018: 'c', 106202: 'g', 108582: 'c', 108713: 'c', 109343: 'g', 115001: 'c', 115197: 't', 115512: 'c', 124822: 'g'};
  for (const [id, k] of Object.entries(SCAN)) if (!KNOWN[id]) KNOWN[id] = k[0] === 't' ? {roof: true, tin: [168, 170, 172], floors: 3} : k[0] === 'l' ? {roof: true, tile: [138, 112, 98], trad: true} : {roof: false, grain: k[0] === 'g', blue: k.includes('b')};
})();
