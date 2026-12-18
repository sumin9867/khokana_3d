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
