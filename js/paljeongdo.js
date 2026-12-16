// Plaza label at the central path junction. Statues at the centres of
// the two planted islands (OSM nodes 2774735791 and 2774735789).
export const court = {
  paljeongdo: {
    id: "paljeongdo", name: "팔정도", number: "34", aliases: ["팔정도 광장"],
    category: "outdoor", group: "야외", defaultVisible: true,
    lon: 127.00017, lat: 37.55821, footprintId: null,
    note: "여덟 갈래 길이 만나는 광장입니다. 명진관 쪽에는 부처님상, 본관 쪽에는 코끼리상이 있습니다.",
  },
  b57: {
    lon: 127.0000998, lat: 37.5580876, mapLabel: "부처님상",
    aliases: ["부처님상", "청동여래입상", "불상"],
    note: "팔정도 명진관 쪽 연꽃대좌 위에 서 있는 청동여래입상입니다.",
  },
  b58: {
    lon: 127.000232, lat: 37.5583902, number: null, mapLabel: "코끼리상",
    aliases: ["코끼리상", "코동", "코끼리 동상"],
    note: "팔정도 옛 분수대 자리에 세워진 보현보살 코끼리상입니다.",
  },
};

export function courtIcon(id) {
  const art = id === "b57"
    ? '<circle cx="16" cy="8" r="7" fill="#f2ce75"/><path fill="#35534a" d="M14 4a2 2 0 014 0q4 3 0 7l5 3 2 7-3 1-2-5 1 9H11l1-10-3 1-2-7h3l1 3 3-2q-4-4 0-7Z"/><path fill="#c18a3c" d="M6 26q6 0 10 2 4-2 10-2l-4 5H10Z"/>'
    : '<path fill="#566474" d="M3 17Q2 6 15 8q9-4 12 5l1 9q2 2 3-2v5q-5 4-7-3l-1-4-2 1v8h-5l-1-6H10l-1 6H4V16l-2 6H1Z"/><path fill="#95a3ae" d="M14 10q10-5 7 6t-7-6Z"/><path fill="#fff7df" d="M22 17l6 3-6-1Z"/><circle cx="24" cy="13" r="1"/>';
  return '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 32 32">' + art + '</svg>';
}
