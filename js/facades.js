// Original illustrated elevations. Reference numbers match the university's
// campus map photos. Dimensions are drawing proportions, not survey data.
const profiles = {
  // wall, glazing, trim, bay spacing, window width/height, panes, relief, description
  w268231222: ["#c6b49b","#465c68","#f0dfbd",3.25,.56,.74,2,"stone","명진관 · 석조 중앙탑과 세로로 긴 격자창"],
  w270032443: ["#fff5df","#398a90","#fffbee",4.2,.98,.64,3,"belt","본관 · 흰 수평 차양과 청록색 연속창"],
  w268231221: ["#e6e5db","#328197","#eefaff",3.5,.94,.68,2,"belt","만해관·법학관 · 푸른 유리와 돌출된 흰 띠"],
  w268782778: ["#efece2","#445e71","#faf7f1",4.8,.97,.49,4,"ribbon","혜화관 · 밝은 외벽을 가로지르는 짙은 띠창"],
  w268782779: ["#b7c6c9","#24556b","#e5e9e9",3.8,.98,.94,2,"belt","혜화별관 · 짙은 청색 유리와 은빛 모서리"],
  w268782777: ["#c4baa5","#3c7375","#e6dac1",3.25,.95,.88,3,"fin","경영관·사회과학관 · 세로 프레임으로 나눈 녹청색 유리"],
  w270033366: ["#e2d9c5","#526c75","#fff4dd",4,.58,.54,2,"stone","문화관 · 둥근 입면과 밝은 석재 패널"],
  w270033367: ["#dfdfda","#364755","#f8f6ed",4.5,.36,.8,1,"panel","학술관 · 은회색 패널과 깊은 세로창"],
  w268782780: ["#cebfa6","#576568","#eee3cb",5,.34,.45,2,"stone","박물관 · 석재와 작은 창으로 표현한 외관"],
  w270032444: ["#e4d7bf","#34788d","#f7e8c9",3.6,.9,.76,2,"belt","다향관 · 밝은 석재와 파란 유리"],
  w270032385: ["#c4cfd2","#5a8397","#eff3eb",5,.75,.31,4,"fin","체육관 · 긴 지붕과 높은 채광창"],
  w268230580: ["#d2b592","#377b79","#f5ddae",4.6,.79,.57,3,"grid","학림관 · 베이지색 격자와 중앙 녹색 유리"],
  w272258961: ["#efdcc5","#5a8189","#fff6e9",4,.83,.64,3,"panel","계산관A · 크림색 벽체와 큰 유리창"],
  w272258960: ["#a55e48","#415960","#f5e3c9",4.1,.62,.53,2,"brick","계산관B · 붉은 벽돌과 흰 차양"],
  w270032386: ["#d6bb9f","#537680","#f4e0c1",4.2,.84,.51,3,"ribbon","학생회관 · 따뜻한 석재색과 수평 창대"],
  w270032530: ["#ac6755","#426971","#ded5bf",3.5,.67,.61,2,"brick","정보문화관Q · 붉은 벽과 회색 문틀"],
  w268230579: ["#d17e56","#438691","#f5ede1",4,.98,.56,3,"belt","정보문화관P · 둥근 주황색 외벽과 옥상 녹지"],
  w270032663: ["#e9e6db","#405462","#fff9e8",3.55,.7,.62,3,"fin","원흥관 · 흰 세로 기둥과 규칙적인 검은 창틀"],
  w270032664: ["#cf7950","#386961","#fae5ca",4,.78,.54,3,"panel","원흥별관 · 주황색 패널과 녹색 유리"],
  w268231939: ["#bf8555","#45616c","#f5c879",3.55,.68,.81,2,"fin","남산학사 · 세로로 이어지는 금빛 창틀과 반복되는 기숙사 창"],
  w268231941: ["#e7ddd0","#427793","#edb55c",3.1,.88,.87,2,"fin","신공학관 · 촘촘한 황금색 차양과 푸른 유리"],
  w270032326: ["#d8c5ae","#524f57","#f3e1c8",3.2,.65,.69,2,"grid","과학관 · 밝은 격자 구조와 길게 이어지는 실험실 창"],
  w268231333: ["#dbd4c6","#246677","#f7ecda",3.8,.96,.82,3,"louver","중앙도서관 · 석재 테두리와 청록색 유리, 수평 루버와 옥상정원"],
  w270031929: ["#dfdac8","#334e51","#fff3d9",4.5,.98,.65,2,"terrace","상록원 · 곡면을 따라 겹쳐지는 밝은 난간"],
  w766905407: ["#b3aaa1","#448798","#d6d4c6",4.1,.84,.56,3,"belt","충무로 영상센터 · 회색 띠와 청록색 유리"],
  w503387916: ["#c6c2b9","#638692","#ece4d7",3.5,.49,.69,2,"panel","반야관 · 회색 석재와 세로창"],
  sculpture: ["#eee4cb","#66857d","#fff6e4",5,.77,.55,4,"panel","조소실습장 · 녹색 지붕과 넓은 작업실 창"],
  w272227564: ["#ba8768","#39595b","#fae2b6",3,.8,.77,2,"panel","카페 · 나무색 창틀"],
  w272227806: ["#e5c18c","#4a6569","#fcf1d7",3,.9,.7,3,"belt","카페 · 크림색 차양"],
  w288727079: ["#b18062","#365056","#f8dbad",3.2,.78,.73,3,"panel","카페 · 나무색 벽과 유리창"],
  w1346181912: ["#cdd9dc","#345568","#f0f3f1",3.5,.92,.76,2,"ribbon","미디어센터 · 은색 외벽과 푸른 유리"],
};

export const facades = Object.fromEntries(Object.entries(profiles).map(([id, row]) => {
  const [wall, glass, trim, bay, width, height, panes, relief, description] = row;
  return [id, {wall, glass, trim, bay, width, height, panes, relief, description}];
}));

export function paintBay(g, p) {
  const rect = (color,x,y,w,h) => { g.fillStyle=color; g.fillRect(x,y,w,h); };
  rect(p.wall,0,0,256,256);
  const brick = p.relief === "brick";
  const course = brick ? 12 : p.relief === "stone" ? 32 : 64;
  for (let y=0; y<256; y+=course) {
    rect("#51423924",0,y,256,2);
    for (let x=(y/course%2)*course; x<256; x+=course*2)
      rect("#51423924",x,y,2,course);
  }
  const w=256*p.width, h=256*p.height, x=(256-w)/2, y=(256-h)*.41;
  rect("#57412c45",x-5,y-4,w+10,h+14);
  rect(p.trim,x-4,y-5,w+8,h+10);
  rect("#283b46",x,y,w,h);
  const glass=g.createLinearGradient(0,y,0,y+h);
  glass.addColorStop(0,"#273f50");
  glass.addColorStop(.18,p.glass);
  glass.addColorStop(1,"#9dc4ca");
  for(let i=0;i<p.panes;i++){
    const left=x+i*w/p.panes, size=w/p.panes;
    rect(glass,left+3,y+4,size-6,h-8);
    if(i%2) rect("#13304530",left+3,y+4,size-6,h-8);
    rect("#fff9e959",left+3,y+4,2,h-8);
  }
  g.save();
  g.beginPath(); g.rect(x+3,y+4,w-6,h-8); g.clip();
  g.fillStyle="#d9f7ff22";
  g.beginPath(); g.moveTo(x+w*.6,y); g.lineTo(x+w*.86,y);
  g.lineTo(x+w*.27,y+h); g.lineTo(x,y+h); g.fill();
  g.restore();
  if(p.height>.6) rect("#243944",x,y+h*.31,w,5);
  rect(p.trim,x-4,y+h,w+8,5);
  rect("#42312535",0,0,256,10);
  rect("#ffffff55",0,246,256,4);
  rect("#3d383b55",0,250,256,6);
}
