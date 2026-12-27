// @ts-nocheck -- the game loop, simulation and UI are ported from the
// original single-file game with only the changes marked "host" below.
// Typed contract: ./types.ts.
import { morph, renderKeyed } from './dom-patch';
import { compile } from './plc-compiler';
import { MA, pipePaths, PL, portXY as portAt, vnorm, WH, wirePath, WW } from './layout'; // host: shared with cabinet-svg.ts
import { GR, INFO, P, svg, WC } from './parts';
import type { EngineHandle, EngineHost } from './types';

export function createEngine(root: HTMLElement, host: EngineHost): EngineHandle {
// host: a view-only page has no editing controls; a stand-in outside the page takes their place.
// DBG: a debugging mission; MAKE: its author putting the faults in, otherwise a player repairing it.
const VIEW=!!host.view,DBG=host.debug,MAKE=!!DBG&&DBG.make,stand=new Map();
const $=i=>root.querySelector('#'+i)||(VIEW||DBG?stand.get(i)||(stand.set(i,document.createElement('div')),stand.get(i)):null);
const offs=[];const on=(t,ev,fn,o)=>{t.addEventListener(ev,fn,o);offs.push(()=>t.removeEventListener(ev,fn,o))};
const G=5;

/* ---------- missions ---------- */
const DEFPROG='// Write boolean statements here, e.g.\n// Q0.0 = I0.0 AND NOT I0.1\n';
const CONVPROG='// Conveyor start/stop with e-stop\n// I0.0 Start (NO)  I0.1 Stop (NC)  I0.2 E-stop (NC)\n// Q0.0 contactor of the conveyor  Q0.1 green lamp\nQ0.0 = (I0.0 OR Q0.0) AND I0.1 AND I0.2\nQ0.1 = Q0.0\n';
const EXC=[['Connection check finds no errors',s=>s.errs()===0],['No short circuits',s=>!R||!R.short]];
const MIS=[
 {id:'m1',name:'Mission 1: Power feed',brief:'Bring power into the cabinet: a main breaker, a 24 V supply, two circuit breakers and a closed terminal row.',checks:[
  ['A DIN rail on the mounting plate',s=>s.n('railL','railS')>=1],
  ['Main breaker 3P clipped onto a rail',s=>s.m('main')>=1],
  ['24 V power supply on a rail',s=>s.m('psu')>=1],
  ['Two 1-pole circuit breakers',s=>s.m('mcb')>=2],
  ['Six terminals, at least one PE',s=>s.m('term','pe')>=6&&s.m('pe')>=1],
  ['Terminal row closed by end stops on both sides',s=>s.closed()],
  ['Every part mounted, nothing colliding',s=>s.clean()]]},
 {id:'m2',name:'Mission 2: Small PLC panel',brief:'A compact controller: CPU with digital I/O, its own supply, protection and field terminals, wired through ducts.',checks:[
  ['Two DIN rails',s=>s.n('railL','railS')>=2],
  ['A horizontal wire duct just above each rail',s=>s.ducts()],
  ['Power supply and CPU on the same rail',s=>s.same('psu','cpu')],
  ['DI and DQ modules plugged in right of the CPU',s=>{const c=s.chain();return c.includes('di')&&c.includes('dq')}],
  ['Main breaker 3P and two 1-pole breakers',s=>s.m('main')>=1&&s.m('mcb')>=2],
  ['Ten terminals, two of them PE',s=>s.m('term','pe')>=10&&s.m('pe')>=2],
  ['Terminal rows closed by end stops',s=>s.closed()],
  ['Every part mounted, nothing colliding',s=>s.clean()]]},
 {id:'m3',name:'Mission 3: Motor control',brief:'Three motors, sensors and a network link. Plan three rows: controller, switching, terminals.',checks:[
  ['Three DIN rails, each with a duct just above',s=>s.n('railL','railS')>=3&&s.ducts()],
  ['CPU with four I/O modules in one row, one analog',s=>{const c=s.chain();return c.length>=4&&c.includes('ai')}],
  ['Power supply on the CPU rail',s=>s.same('psu','cpu')],
  ['Ethernet switch on a rail',s=>s.m('sw')>=1],
  ['Three contactors and three interface relays',s=>s.m('cont')>=3&&s.m('rel')>=3],
  ['Three fuse terminals for the sensors',s=>s.m('fuse')>=3],
  ['Sixteen terminals, three of them PE',s=>s.m('term','pe')>=16&&s.m('pe')>=3],
  ['Terminal rows closed by end stops',s=>s.closed()],
  ['Every part mounted, nothing colliding',s=>s.clean()]]},
 {id:'m4',name:'Mission 4: Conveyor start/stop',brief:'Everything is mounted and the program is loaded. Wire it, one wire per screw: where a point must reach several places, branch through the red (+24 V), blue (0 V), grey (phase) or green-yellow (PE) distribution block. Mains through the main breaker to the supply and the contactor, 24 V to the CPU, buttons to inputs I0.0–I0.2, contactor coil and lamp to outputs Q0.0–Q0.1, contactor to the conveyor motor. Then try it in Operate.',checks:[
  ['24 V supply live, fed through the main breaker',s=>s.t().psu],
  ['PLC powered and in RUN',s=>s.t().cpu&&SIM.run&&!!PROG.fn],
  ['Start, Stop and E-stop wired to PLC inputs',s=>['pb','pbs','estop'].every(t=>items.some(i=>i.t===t&&(FA.get(i.id)||[]).some(a=>a[0]==='I')))],
  ['Pressing Start runs the conveyor',s=>s.t().start],
  ['Pressing Stop halts it',s=>s.t().stop],
  ['E-stop halts it, and it stays off after reset',s=>s.t().estop],
  ['Green lamp lights while the conveyor runs',s=>s.t().lamp],
  ['No short circuits',s=>!s.t().short],
  ['Every cabinet part mounted, nothing colliding',s=>s.clean()]]},
 {id:'m5',name:'Mission 5: Hardwired emergency stop',brief:'A PLC can hang with an output stuck on, so an emergency stop must never rely on the program alone. Feed +24 V through E-stop S3 into the spare red distribution block; from there to input I0.2 and to the coil of safety relay K2. Put K2\'s contact 11–14 between output Q0.0 and contactor coil K1 A1, so hitting the E-stop drops the conveyor even if Q0.0 stays on. Earth the conveyor, keep Start (I0.0) and Stop (I0.1) working, and light red lamp H2 from Q0.2 while the E-stop is pressed.',checks:[
  ['24 V supply live, PLC powered and in RUN',s=>s.t().psu&&s.t().cpu&&SIM.run&&!!PROG.fn],
  ['Pressing Start runs the conveyor, Stop halts it',s=>s.t().start&&s.t().stop],
  ['E-stop halts it, and it stays off after reset',s=>s.t().estop],
  ['E-stop cuts the contactor in hardware, even with Q0.0 stuck on',s=>s.t().hard],
  ['Conveyor motor earthed (PE)',s=>s.t().pe],
  ['Red lamp lights while the E-stop is pressed',s=>s.t().alarm],
  ['No short circuits',s=>!s.t().short],
  ['Every cabinet part mounted, nothing colliding',s=>s.clean()]]},
 {id:'m6',name:'Mission 6: Debug a faulty conveyor',brief:'Debugging. This conveyor was commissioned in a hurry. The ticket says: it will not start, the green lamp never lights, and when it was forced on the belt ran backwards. The safety inspector also flagged it. Design: I0.0 Start (NO), I0.1 Stop (NC), I0.2 E-stop (NC); Q0.0 contactor K1, Q0.1 green lamp H1. Nothing needs adding: find the four faults in the wiring and the program and fix them. In Operate, watch the I/O list while you press buttons, select parts to see their wiring, and read the connection check.',checks:[
  ['24 V supply live, PLC powered and in RUN',s=>s.t().psu&&s.t().cpu&&SIM.run&&!!PROG.fn],
  ['Pressing Start runs the conveyor',s=>s.t().start],
  ['The belt runs forwards',s=>s.t().fwd],
  ['Pressing Stop halts it',s=>s.t().stop],
  ['E-stop halts it, and it stays off after reset',s=>s.t().estop],
  ['Green lamp lights while the conveyor runs',s=>s.t().lamp],
  ['Conveyor motor earthed (PE)',s=>s.t().pe],
  ['No short circuits',s=>!s.t().short],
  ['Every cabinet part mounted, nothing colliding',s=>s.clean()]]},
 {id:'free',name:'Free build',brief:'No set task: build, wire and program whatever machine you like. To pass inspection it needs a PLC cabinet and at least one machine, properly wired together.',checks:[
  ['Every cabinet part mounted, nothing colliding',s=>s.clean()],
  ['PLC cabinet: powered CPU with a digital output module',s=>s.chain().includes('dq')&&!!R&&!!R.cpu[AM.cpu]],
  ['A machine in the machine diagram: motor, conveyor, pump or valve',s=>s.n(...MACHINES)>=1],
  ['Every machine runs from a PLC output, motors earthed (PE)',()=>machinesDriven()],
  ['No field device, contactor or relay left unwired',()=>allWired()],
  ['Connection check finds no errors',s=>s.errs()===0],
  ['No short circuits',s=>!R||!R.short]]},
 {id:'ex1',ex:1,name:'Example: Conveyor start/stop',brief:'Finished example. In Operate, press S1 Start: K1 pulls in and the belt runs. S2 Stop or S3 E-stop halts it. The three buttons take +24 V from a terminal row bridged with a red jumper bar. Select any part to see how it is wired.',checks:EXC},
 {id:'ex2',ex:1,name:'Example: Two-tank transfer',brief:'Finished example: two tanks joined by two valves. In Operate, turn S1 to I (auto). Y2 empties T2 from its bottom into the top of T1 until low-level switch B1 (20 %) trips; then Y1 empties T1 from its bottom into the top of T2 until high-level switch B2 (80 %) trips, and the cycle repeats. Select a valve to see or change what each end is piped to.',checks:EXC},
 {id:'ex3',ex:1,name:'Example: Reversing motor',brief:'Finished example. S1 runs the motor forwards through K1, S2 backwards through K2, which swaps two phases. S3 stops. The program interlocks K1 and K2, and limit switches B1 and B2 stop each direction.',checks:EXC},
 {id:'ex4',ex:1,name:'Example: Pump with level control',brief:'Finished example: pump M1 keeps header tank T2 topped up while consumers draw from it. In Operate, turn S1 to I (auto). When T2 falls below low-level switch B1 (30 %), K1 starts the pump, which sucks from the bottom of storage tank T1 and pushes into the top of T2 until high-level switch B2 (85 %) trips. If T1 drops below B3 (25 %) the pump stops so it never runs dry, and valve Y1 refills T1 until 5 s after B3 is covered again (red lamp H2). Select the pump to see or change its suction, discharge and flow.',checks:EXC}
];
if(DBG)MIS.push({id:'debug',name:'Debugging mission',brief:DBG.brief,checks:MAKE?[
  ['The machine you copied works',()=>srcOk],
  ['At least one fault made',()=>faults().n>0],
  ['The machine no longer does everything it should',s=>faults().n>0&&!(healthy(s)&&works())]]
 :[...MIS.find(m=>m.id==='free').checks,
  ['No burnt wire or broken part left in the machine',()=>!items.some(i=>i.broken)&&!wires.some(w=>w.burnt)],
  ['The machine does everything the original did',s=>healthy(s)&&!items.some(i=>i.broken)&&!wires.some(w=>w.burnt)&&works()]]});
const mk=(id,t,x,y,o)=>{const z=P[t].k==='fld'?MA:PL;return{id,t,x:x+z.x,y:y+z.y,...(o?{o}:{})}};
const START={
 m1:{items:[mk(1,'ductH',180,190),mk(2,'railL',180,300),mk(3,'main',190,254)]},
 m2:{items:[mk(1,'ductH',180,40),mk(2,'railL',180,130)]},
 m3:{items:[mk(1,'railL',180,121)]},
 free:{items:[]}
};
{
 const B=()=>[mk(1,'ductH',40,20),mk(2,'railL',40,131),mk(3,'feed',40,102),mk(4,'main',100,85),mk(5,'psu',190,69),mk(6,'cpu',300,64),mk(7,'di',420,64),mk(8,'dq',466,64),mk(9,'ductH',40,240),mk(10,'railL',40,330),mk(12,'ductV',700,20),
  mk(20,'distR',530,102),mk(21,'distB',562,102),mk(22,'distG',594,102),mk(23,'distPE',626,102)];
 const BW=[['3.L1','4.1'],['3.L2','4.3'],['3.L3','4.5'],['4.2','22.a'],['22.b','5.L'],['3.N','5.N'],['3.PE','23.a'],['23.b','5.PE'],['5.p1','20.a'],['20.b','6.L+'],['5.m1','21.a'],['21.b','6.M']];
 const wl=(it,a)=>[...BW,...a].map(([x,y],i)=>({id:i+1,a:x,b:y,c:autoCol(x,y,it)}));
 START.m4={prog:CONVPROG,items:[...B(),mk(11,'cont',60,288),mk(13,'pb',120,150),mk(14,'pbs',180,150),mk(15,'estop',240,146),mk(16,'lampG',330,150),mk(17,'conv',560,180)]};
 START.ex1={prog:CONVPROG,items:[...B(),mk(34,'stop',190,317),mk(31,'term',200,301),mk(32,'term',210,301),mk(33,'term',220,301),mk(35,'stop',230,317),mk(36,'jmp3',200,338),mk(11,'cont',60,288),mk(13,'pb',120,150),mk(14,'pbs',180,150),mk(15,'estop',240,146),mk(16,'lampG',330,150),mk(17,'conv',560,180)],
  wires:([['20.c','31.t'],['31.b','13.13'],['13.14','7.c0'],['32.b','14.11'],['14.12','7.c1'],['33.b','15.11'],['15.12','7.c2'],['8.c0','11.A1'],['21.c','11.A2'],['22.c','11.1'],['4.4','11.3'],['4.6','11.5'],['11.2','17.U'],['11.4','17.V'],['11.6','17.W'],['23.c','17.PE'],['8.c1','16.X1'],['21.d','16.X2']])};
 START.ex2={prog:'// Two-tank transfer cycle\n// I0.0 S1 auto  I0.1 B1 low level (on below 20 %)  I0.2 B2 high level (on at 80 %)\n// Q0.0 Y1 moves T1 into T2  Q0.1 Y2 moves T2 back into T1  Q0.2 H1 filling  Q0.3 H2 full\nSET M0.0 = I0.0 AND I0.1\nRESET M0.0 = I0.2 OR NOT I0.0\nQ0.0 = M0.0\nQ0.1 = I0.0 AND NOT M0.0\nQ0.2 = M0.0\nQ0.3 = I0.2\n',
  items:[...B(),mk(29,'distB',60,301),mk(13,'sel',60,150),mk(37,'tank',180,170,{lv:50,out:0}),mk(16,'tank',500,170,{lv:50,out:0}),mk(14,'lvl',612,274,{inv:true}),mk(15,'lvl',612,189,{inv:false}),mk(17,'valve',340,330,{a:{tk:37,at:'bottom'},b:{tk:16,at:'top'},rt:10}),mk(30,'valve',400,90,{a:{tk:37,at:'top'},b:{tk:16,at:'bottom'},rt:8}),mk(18,'lampG',800,150),mk(19,'lampR',860,150)],
  wires:([['20.c','13.13'],['13.14','7.c0'],['20.d','14.BN'],['21.c','14.BU'],['14.BK','7.c1'],['20.e','15.BN'],['21.d','15.BU'],['15.BK','7.c2'],['8.c0','17.A1'],['21.e','17.A2'],['8.c1','30.A1'],['21.f','29.a'],['29.b','30.A2'],['8.c2','18.X1'],['29.c','18.X2'],['8.c3','19.X1'],['29.d','19.X2']])};
 START.ex3={prog:'// Reversing motor with interlock\n// I0.0 S1 forward  I0.1 S2 reverse  I0.2 S3 stop (NC)\n// I0.3 B1 forward end  I0.4 B2 reverse end\n// Q0.0 K1 forward  Q0.1 K2 reverse (never both)\nQ0.0 = (I0.0 OR Q0.0) AND I0.2 AND NOT I0.3 AND NOT Q0.1\nQ0.1 = (I0.1 OR Q0.1) AND I0.2 AND NOT I0.4 AND NOT Q0.0\n',
  items:[...B(),mk(11,'cont',60,288),mk(18,'cont',124,288),mk(24,'distG',210,301),mk(25,'distG',242,301),mk(26,'distG',290,301),mk(27,'distG',322,301),mk(28,'distG',354,301),
   mk(13,'pb',100,150),mk(14,'pb',160,150),mk(15,'pbs',220,150),mk(16,'limit',320,146),mk(17,'limit',380,146),mk(19,'motor',620,170)],
  wires:([['20.c','13.13'],['13.14','7.c0'],['20.d','14.13'],['14.14','7.c1'],['20.e','15.11'],['15.12','7.c2'],['20.f','16.13'],['16.14','7.c3'],['5.p2','17.13'],['17.14','7.c4'],
   ['8.c0','11.A1'],['21.c','11.A2'],['8.c1','18.A1'],['21.d','18.A2'],
   ['22.c','11.1'],['22.d','18.1'],['4.4','24.a'],['24.b','11.3'],['24.c','18.3'],['4.6','25.a'],['25.b','11.5'],['25.c','18.5'],
   ['11.2','26.a'],['18.6','26.b'],['26.c','19.U'],['11.4','27.a'],['18.4','27.b'],['27.c','19.V'],['11.6','28.a'],['18.2','28.b'],['28.c','19.W'],['23.c','19.PE']])};
 START.ex4={prog:'// Pump with level control and dry-run protection\n// I0.0 S1 auto  I0.1 B1 T2 low (on below 30 %)  I0.2 B2 T2 high (on at 85 %)  I0.3 B3 water in T1 (on at 25 %)\n// Q0.0 K1 pump M1  Q0.1 H1 pump running  Q0.2 Y1 refills T1  Q0.3 H2 refilling\nSET M0.0 = I0.0 AND I0.1\nRESET M0.0 = I0.2 OR NOT I0.0\nQ0.0 = M0.0 AND I0.3\nQ0.1 = Q0.0\nQ0.2 = I0.0 AND TOF(NOT I0.3, 5s)\nQ0.3 = Q0.2\n',
  items:[...B(),mk(11,'cont',60,288),mk(29,'distB',130,301),mk(13,'sel',760,150),mk(30,'tank',140,170,{lv:90,out:0}),mk(31,'tank',520,170,{lv:50,out:1.5}),
   mk(14,'lvl',632,260,{inv:true}),mk(15,'lvl',632,182,{inv:false}),mk(17,'lvl',252,267,{inv:false}),
   mk(18,'pump',330,300,{a:{tk:30,at:'bottom'},b:{tk:31,at:'top'},rt:6}),mk(19,'valve',40,110,{a:null,b:{tk:30,at:'top'},rt:20}),mk(24,'lampG',830,150),mk(25,'lampR',890,150)],
  wires:([['20.c','13.13'],['13.14','7.c0'],['20.d','14.BN'],['21.c','14.BU'],['14.BK','7.c1'],['20.e','15.BN'],['21.d','15.BU'],['15.BK','7.c2'],['20.f','17.BN'],['21.e','17.BU'],['17.BK','7.c3'],
   ['8.c0','11.A1'],['21.f','29.a'],['29.b','11.A2'],['22.c','11.1'],['4.4','11.3'],['4.6','11.5'],['11.2','18.U'],['11.4','18.V'],['11.6','18.W'],['23.c','18.PE'],
   ['8.c1','24.X1'],['29.c','24.X2'],['8.c2','19.A1'],['29.d','19.A2'],['8.c3','25.X1'],['29.e','25.X2']])};
 // Mission 5: mounted, mains and motor power wired; the safety circuit, earth and red lamp are the task.
 START.m5={prog:CONVPROG+'// Q0.2 red lamp H2: light it while the E-stop is pressed\n',items:[...B(),mk(11,'cont',60,288),mk(18,'rel',130,293),mk(19,'distR',160,301),mk(13,'pb',120,150),mk(14,'pbs',180,150),mk(15,'estop',240,146),mk(16,'lampG',330,150),mk(24,'lampR',380,150),mk(17,'conv',560,180)],
  wires:[['22.c','11.1'],['4.4','11.3'],['4.6','11.5'],['11.2','17.U'],['11.4','17.V'],['11.6','17.W']]};
 // Mission 6: complete but with four planted faults: Stop on I0.3 instead of I0.1, motor V and W
 // swapped, conveyor PE missing, and the lamp driven from Q0.2 in the program.
 START.m6={prog:'// Conveyor start/stop with e-stop\n// I0.0 Start (NO)  I0.1 Stop (NC)  I0.2 E-stop (NC)\n// Q0.0 contactor of the conveyor  Q0.1 green lamp\nQ0.0 = (I0.0 OR Q0.0) AND I0.1 AND I0.2\nQ0.1 = Q0.2\n',
  items:[...B(),mk(11,'cont',60,288),mk(13,'pb',120,150),mk(14,'pbs',180,150),mk(15,'estop',240,146),mk(16,'lampG',330,150),mk(17,'conv',560,180)],
  wires:[['20.c','13.13'],['13.14','7.c0'],['20.d','14.11'],['14.12','7.c3'],['20.e','15.11'],['15.12','7.c2'],['8.c0','11.A1'],['21.c','11.A2'],
   ['22.c','11.1'],['4.4','11.3'],['4.6','11.5'],['11.2','17.U'],['11.4','17.W'],['11.6','17.V'],['8.c1','16.X1'],['21.d','16.X2']]};
 for(const k of['ex1','ex2','ex3','ex4','m5','m6'])START[k].wires=wl(START[k].items,START[k].wires);
}

if(DBG)START.debug=MAKE?DBG.source:DBG.data;

/* ---------- host: names, help text and briefs come from the backend catalog ---------- */
for(const p of host.catalog.parts)if(P[p.type]){P[p.type].n=p.name;INFO[p.type]=[p.what,p.how]}
for(const m of host.catalog.missions){const x=MIS.find(z=>z.id===m.id);if(x){x.name=m.name;x.brief=m.brief}}
let PRG=host.progress||{},passSig='',verSig='';

/* ---------- state ---------- */
let S={mid:'m1',saves:{}},items=[],wires=[],tool=null,sel=null,selW=null,drag=null,barDrag=null,armed=false,undo=[],nid=1,wid=1,scale=.6,gpos=null,lastP=null;
let mode=VIEW?'op':'build',wcol=0,wStart=null,wDrag=false,opHeld=null;
let SU=null,PN=new Map(),CK=[],V={rail:new Map(),prob:new Map()},AM={m:new Map(),cpu:null},FA=new Map(),CHT=new Map(),TAG=new Map(),R=null,PROG={fn:null,errs:[],n:0};
let SIM={press:{},q:{},m:{},tim:{},run:true};
const world=$('world'),ghost=$('ghost'),wg=$('wg'),rub=$('rub'),els=new Map();
const mis=()=>MIS.find(m=>m.id===S.mid)||MIS[0];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const kind=t=>P[t].k;
const byId=id=>items.find(i=>i.id===id);
const tankOf=s=>items.find(t=>t.t==='tank'&&Math.abs(s.x-(t.x+t.w-8))<1&&s.y+21>=t.y+11&&s.y+21<=t.y+t.h-16);
const lpoint=(s,t)=>clamp((t.y+t.h-17-(s.y+21))/(t.h-29)*100,0,100);
const lvlOut=s=>{const t=tankOf(s);if(!t||!t.o)return false;const on=t.o.lv>=lpoint(s,t);return s.o&&s.o.inv?!on:on};
const jTerms=j=>items.filter(i=>i.t==='term'&&Math.abs(i.y+i.h/2-(j.y+j.h/2))<1&&i.x>=j.x-.5&&i.x+i.w<=j.x+j.w+.5).sort((a,b)=>a.x-b.x);
const jLinks=()=>{const L=[];for(const j of items)if(P[j.t].k==='jmp'){const t=jTerms(j);for(let n=1;n<t.length;n++)L.push([t[0].id+'.t',t[n].id+'.t'])}return L};
const jOnRail=(j,r)=>Math.abs(j.y+j.h/2-(r.y+r.h/2))<1&&j.x>=r.x-.5&&j.x+j.w<=r.x+r.w+.5;
const act=(i,st)=>i.t==='lvl'?lvlOut(i):!!st.press[i.id];
function defO(t,x,y){if(t==='tank')return{lv:50,out:0};if(t==='lvl')return{inv:false};
 if(t==='pump'){let b=null,bd=360;for(const k of items)if(k.t==='tank'){const d=Math.hypot(k.x+k.w/2-x-60,k.y+k.h/2-y-38);if(d<bd){bd=d;b=k}}if(!b)return{a:null,b:null,rt:8};return b.x+b.w/2<x+60?{a:{tk:b.id,at:'bottom'},b:null,rt:8}:{a:null,b:{tk:b.id,at:'top'},rt:8}}if(t==='valve'){let b=null,bd=320;for(const k of items)if(k.t==='tank'){const d=Math.hypot(k.x+k.w/2-x-30,k.y+k.h/2-y-32);if(d<bd){bd=d;b=k}}if(!b)return{a:null,b:null,rt:10};const e={tk:b.id,at:y+32<b.y+b.h/2?'top':'bottom'};return b.x+b.w/2<x+30?{a:e,b:null,rt:10}:{a:null,b:e,rt:10}}}
const vEnds=v=>[v.o.a,v.o.b].map(e=>{const t=e&&byId(e.tk);return t&&t.t==='tank'&&t.o?{t,at:e.at}:null}).filter(Boolean);
function vdesc(v){const E=vEnds(v),nm=e=>TAG.get(e.t.id)||'tank',src=E.filter(e=>e.at==='bottom'),dst=E.filter(e=>e.at==='top');
 if(src.length===1&&dst.length===1)return src[0].t===dst[0].t?'Both ends on the same tank: nothing changes.':`When open it moves liquid out of the bottom of ${nm(src[0])} into the top of ${nm(dst[0])}.`;
 if(src.length===2)return`When open ${nm(src[0])} and ${nm(src[1])} level out through their bottoms.`;if(dst.length===2)return'Both ends on tank tops: nothing flows.';
 if(src.length)return`When open it drains ${nm(src[0])} from its bottom to waste.`;if(dst.length)return`When open it fills ${nm(dst[0])} from the supply.`;return'Not piped to a tank.'}
const pEnds=p=>[p.o.a,p.o.b].map(e=>{const t=e&&byId(e.tk);return t&&t.t==='tank'&&t.o?t:null});
function pdesc(p){const[s,d]=pEnds(p),nm=t=>TAG.get(t.id)||'tank';
 if(s&&d)return s===d?'Suction and discharge on the same tank: it only circulates.':`When running it pumps liquid out of the bottom of ${nm(s)} into the top of ${nm(d)}.`;
 if(s)return`When running it pumps ${nm(s)} empty to the drain.`;if(d)return`When running it fills ${nm(d)} from a well (unlimited supply).`;return'Not piped to a tank: it would pump from a well to the drain.'}
let FLOW={};
function flow(dt){FLOW={};const k=dt/1000;
 for(const p of items)if(p.t==='pump'&&p.o&&R&&R.mot[p.id]){const[s,d]=pEnds(p);if(!s&&!d)continue;if(s&&s===d){if(s.o.lv>0)FLOW[p.id]=1;continue}
  let x=p.o.rt*k;if(s)x=Math.min(x,s.o.lv);if(d)x=Math.min(x,100-d.o.lv);if(s)s.o.lv-=x;if(d)d.o.lv+=x;if(x>1e-6)FLOW[p.id]=1}
 for(const v of items)if(v.t==='valve'&&v.o&&R&&R.en[v.id]){const E=vEnds(v);if(!E.length)continue;const a=v.o.rt*k,src=E.filter(e=>e.at==='bottom'),dst=E.filter(e=>e.at==='top');let x=0;
  if(src.length===1&&dst.length===1){if(src[0].t!==dst[0].t){x=Math.min(a,src[0].t.o.lv,100-dst[0].t.o.lv);src[0].t.o.lv-=x;dst[0].t.o.lv+=x}}
  else if(src.length===2){const[h,l]=src[0].t.o.lv>=src[1].t.o.lv?src:[src[1],src[0]];x=Math.min(a,(h.t.o.lv-l.t.o.lv)/2);h.t.o.lv-=x;l.t.o.lv+=x}
  else if(src.length===1){x=Math.min(a,src[0].t.o.lv);src[0].t.o.lv-=x}
  else if(dst.length===1){x=Math.min(a,100-dst[0].t.o.lv);dst[0].t.o.lv+=x}
  if(x>1e-6)FLOW[v.id]=1}
 for(const t of items)if(t.t==='tank'&&t.o&&t.o.out)t.o.lv=clamp(t.o.lv-t.o.out*k,0,100)}

function validate(){
 const rails=items.filter(i=>kind(i.t)==='rail'),rail=new Map(),prob=new Map();
 const add=(i,m)=>{if(!prob.has(i.id))prob.set(i.id,[]);prob.get(i.id).push(m)};
 for(const i of items)if(kind(i.t)==='dev'){
  const r=rails.find(r=>Math.abs(i.y+i.h/2-(r.y+r.h/2))<.5&&i.x>=r.x-.5&&i.x+i.w<=r.x+r.w+.5);
  r?rail.set(i.id,r.id):add(i,'not clipped onto a DIN rail');
 }
 for(const j of items)if(kind(j.t)==='jmp'){const n=jTerms(j).length,p=j.w/10;if(!n)add(j,'not on terminals');else if(n<p)add(j,`covers ${p} positions but only ${n} terminals`)}
 for(let a=0;a<items.length;a++)for(let b=a+1;b<items.length;b++){
  const A=items[a],B=items[b],ka=kind(A.t),kb=kind(B.t);
  if(ka==='fld'||kb==='fld'||ka==='jmp'||kb==='jmp'||(ka==='rail'&&kb==='dev')||(ka==='dev'&&kb==='rail'))continue;
  if(A.x<B.x+B.w-.5&&B.x<A.x+A.w-.5&&A.y<B.y+B.h-.5&&B.y<A.y+A.h-.5){add(A,'collides with '+P[B.t].n.toLowerCase());add(B,'collides with '+P[A.t].n.toLowerCase())}
 }
 return{rail,prob};
}
function amap(){
 const m=new Map(),cpu=items.find(c=>c.t==='cpu'&&V.rail.get(c.id));if(!cpu)return{m,cpu:null};
 const r=V.rail.get(cpu.id),io=items.filter(i=>['di','dq','ai'].includes(i.t)&&V.rail.get(i.id)===r);
 let cur=cpu.x+cpu.w,f,n={I:0,Q:0,IW:0};
 while((f=io.find(i=>Math.abs(i.x-cur)<1))){const k=f.t==='di'?'I':f.t==='dq'?'Q':'IW';m.set(f.id,{k,b:n[k]++});cur+=f.w}
 return{m,cpu:cpu.id};
}
function ctx(){
 const T=(...t)=>items.filter(i=>t.includes(i.t)),on=i=>V.rail.get(i.id);let tc=null;
 return{
  t:()=>tc||(tc=runTest()),
  errs:()=>CK.filter(c=>c.l===2).length,
  n:(...t)=>T(...t).length,
  m:(...t)=>T(...t).filter(on).length,
  clean:()=>items.some(i=>kind(i.t)!=='fld')&&V.prob.size===0,
  same:(a,b)=>T(a).some(x=>on(x)&&T(b).some(y=>on(y)===on(x))),
  ducts:()=>{const rs=T('railL','railS');return rs.length>0&&rs.every(r=>T('ductH').some(d=>d.x<r.x+r.w&&r.x<d.x+d.w&&r.y-(d.y+d.h)>=0&&r.y-(d.y+d.h)<=100))},
  chain:()=>{let best=[];for(const c of T('cpu')){const r=on(c);if(!r)continue;const io=T('di','dq','ai').filter(i=>on(i)===r);let cur=c.x+c.w,l=[],f;while((f=io.find(i=>Math.abs(i.x-cur)<1))){l.push(f.t);cur+=f.w}if(l.length>best.length)best=l}return best},
  closed:()=>{const g=T('term','pe').filter(on),rs=[...new Set(g.map(on))];return rs.length>0&&rs.every(r=>{const a=g.filter(i=>on(i)===r),lo=Math.min(...a.map(i=>i.x)),hi=Math.max(...a.map(i=>i.x+i.w)),st=T('stop').filter(i=>on(i)===r);return st.some(i=>Math.abs(i.x+i.w-lo)<1)&&st.some(i=>Math.abs(i.x-hi)<1)})}
 };
}

/* ---------- electrical simulation ---------- */
function uf(){const par={};const find=k=>{let r=k;while(par[r]!==undefined)r=par[r];while(par[k]!==undefined&&par[k]!==r){const n=par[k];par[k]=r;k=n}return r};return{find,uni:(a,b)=>{a=find(a);b=find(b);if(a!==b)par[a]=b}}}
const COND={
 rel:(p,e)=>e?[['11','14']]:[], cont:(p,e)=>e?[['1','2'],['3','4'],['5','6'],['13','14']]:[],
 pb:p=>p?[['13','14']]:[], sel:p=>p?[['13','14']]:[], limit:p=>p?[['13','14']]:[],
 pbs:p=>p?[]:[['11','12']], estop:p=>p?[]:[['11','12']]
};
function solve(st){
 let cur={en:{},psu:{},cpu:{},sp:{}},key='',U,lab;
 for(let it=0;it<10;it++){
  U=uf();lab={};
  for(const w of wires)if(!w.burnt)U.uni(w.a,w.b);
  for(const[a,b]of jLinks())U.uni(a,b);
  for(const i of items){const d=P[i.t],p=i.id+'.';if(d.L&&!(i.broken&&BREAKS[i.t]))for(const[a,b]of d.L)U.uni(p+a,p+b);const c=COND[i.t];if(c)for(const[a,b]of c(i.broken?0:st.press[i.id],cur.en[i.id]))U.uni(p+a,p+b)}
  const add=(k,l)=>{const r=U.find(k);(lab[r]||(lab[r]=new Set())).add(l)};
  for(const i of items){const p=i.id+'.';
   if(i.t==='feed')['L1','L2','L3','N','PE'].forEach(n=>add(p+n,n));
   else if(i.t==='psu'&&cur.psu[i.id]){add(p+'p1','P24');add(p+'m1','M0')}
   else if(i.t==='dq'){const a=AM.m.get(i.id);if(a&&cur.cpu[AM.cpu]&&!i.broken)for(let c=0;c<8;c++)if(st.q['Q'+a.b+'.'+c])add(p+'c'+c,'P24')}
   else if((i.t==='prox'||i.t==='photo'||i.t==='lvl')&&cur.sp[i.id]&&act(i,st))add(p+'BK','P24');
  }
  const has=(k,l)=>{const s=lab[U.find(k)];return!!s&&s.has(l)},pw=(a,b)=>(has(a,'P24')&&has(b,'M0'))||(has(b,'P24')&&has(a,'M0'));
  const nx={en:{},psu:{},cpu:{},sp:{}};
  for(const i of items){if(i.broken)continue;const p=i.id+'.';switch(i.t){
   case'psu':nx.psu[i.id]=['L1','L2','L3'].some(l=>has(p+'L',l))&&has(p+'N','N');break;
   case'cpu':nx.cpu[i.id]=has(p+'L+','P24')&&has(p+'M','M0');break;
   case'prox':case'photo':case'lvl':nx.sp[i.id]=has(p+'BN','P24')&&has(p+'BU','M0');break;
   case'rel':case'cont':case'valve':nx.en[i.id]=pw(p+'A1',p+'A2');break;
   case'lampG':case'lampR':nx.en[i.id]=pw(p+'X1',p+'X2');break;
  }}
  const k=JSON.stringify(nx);cur=nx;if(k===key)break;key=k;
 }
 const has=(k,l)=>{const s=lab[U.find(k)];return!!s&&s.has(l)};
 const r={...cur,mot:{},di:{},dq:{},short:false,scw:new Set(),lab:k=>lab[U.find(k)]};
 const cpuOn=!!(AM.cpu&&cur.cpu[AM.cpu]);
 for(const i of items){const p=i.id+'.';
  if(i.t==='motor'||i.t==='conv'||i.t==='pump'){const ph=['U','V','W'].map(n=>{const s=lab[U.find(p+n)];const l=s?[...s].filter(x=>/^L[123]$/.test(x)):[];return l.length===1?+l[0][1]:0});
   if(!i.broken&&ph.every(Boolean)&&new Set(ph).size===3){const inv=(ph[0]>ph[1])+(ph[0]>ph[2])+(ph[1]>ph[2]);r.mot[i.id]=inv%2?-1:1}}
  const a=AM.m.get(i.id);
  if(a&&cpuOn&&i.t==='di')r.di[i.id]=[...Array(8)].map((_,c)=>!i.broken&&has(p+'c'+c,'P24')?'1':'0').join('');
  if(a&&cpuOn&&i.t==='dq')r.dq[i.id]=[...Array(8)].map((_,c)=>st.q['Q'+a.b+'.'+c]?'1':'0').join('');
 }
 const bad=new Set();
 for(const k in lab){const s=lab[k],live=[...s].filter(x=>x!=='PE');if(live.length>1||(s.has('PE')&&live.length))bad.add(k)}
 if(bad.size){r.short=true;for(const w of wires)if(bad.has(U.find(w.a)))r.scw.add(w.id);r.shortWhat=[...lab[[...bad][0]]].map(x=>({P24:'+24 V',M0:'0 V'}[x]||x)).join(' meets ')}
 return r;
}
function step(st,dt){
 let r=solve(st);const on=AM.cpu&&r.cpu[AM.cpu];
 if(on&&st.run&&PROG.fn){
  const I={};for(const[id,a]of AM.m)if(a.k==='I'){const b=r.di[id]||'00000000';for(let c=0;c<8;c++)I['I'+a.b+'.'+c]=b[c]==='1'}
  const q={...st.q};PROG.fn({I,Q:q,M:st.m,T:st.tim,dt});st.q=q;r=solve(st);
 }else if(Object.keys(st.q).length){st.q={};r=solve(st)}
 return r;
}
function runTest(){
 const f=t=>items.find(i=>i.t===t),pb=f('pb'),ps=f('pbs'),es=f('estop'),cv=f('conv')||f('motor'),lp=f('lampG'),lr=f('lampR');
 const st={press:{},q:{},m:{},tim:{},run:SIM.run};let r=solve(st);
 const out={psu:Object.values(r.psu).some(Boolean),cpu:!!(AM.cpu&&r.cpu[AM.cpu]),short:r.short};
 if(!pb||!cv)return out;
 const run=n=>{for(let k=0;k<n;k++)r=step(st,100)},mot=()=>!!r.mot[cv.id],lamp=()=>!!(lp&&r.en[lp.id]),red=()=>!!(lr&&r.en[lr.id]);
 const pe=!!r.lab(cv.id+'.PE')?.has('PE');
 const tap=i=>{if(i){st.press[i.id]=1;run(3);st.press[i.id]=0}run(4)};
 run(3);const idle=!mot();
 tap(pb);const s1=idle&&mot(),l1=lamp(),fwd=s1&&r.mot[cv.id]===1;
 tap(ps);const s2=s1&&!!ps&&!mot(),l2=!lamp();
 tap(pb);const s3=mot();
 // Hardware cut: hit the E-stop but hold the outputs as they are, as if the PLC had hung.
 const hard=s3&&!!es&&!solve({...st,press:{...st.press,[es.id]:1}}).mot[cv.id];
 if(es)st.press[es.id]=1;run(4);const e1=s3&&!!es&&!mot(),a1=red();
 if(es)st.press[es.id]=0;run(4);const e2=!mot(),a2=!red();
 return{...out,start:s1,stop:s2,estop:e1&&e2,lamp:s1&&l1&&l2&&!!lp,fwd,pe,hard,alarm:e1&&a1&&a2};
}

/* ---------- host: debugging missions ---------- */
// What each part no longer does once broken. Switches keep their contact at rest.
const BREAKS={main:'It passes no current.',mcb:'It passes no current.',fuse:'It passes no current.',psu:'It gives no 24 V.',cpu:'It never starts.',di:'It reads every input as 0.',dq:'It switches no output on.',
 cont:'Its coil never pulls in.',rel:'Its coil never pulls in.',pb:'Its contact never closes.',sel:'Its contact never closes.',limit:'Its contact never closes.',pbs:'Its contact never opens.',estop:'Its contact never opens.',
 prox:'Its output never switches on.',photo:'Its output never switches on.',lvl:'Its output never switches on.',lampG:'It never lights.',lampR:'It never lights.',motor:'It never turns.',conv:'It never turns.',pump:'It never turns.',valve:'It never opens.'};
const wkey=w=>[w.a,w.b].sort().join('|');
/** The author's faults so far, counted as the server does (faults.ts). */
function faults(){
 const was=new Set(DBG.source.wires.map(wkey)),is=new Set(wires.map(wkey)),gone=[...was].filter(k=>!is.has(k)).length,added=[...is].filter(k=>!was.has(k)).length;
 const burnt=wires.filter(w=>w.burnt).length,broken=items.filter(i=>i.broken).length,wiring=Math.max(gone,added),c=(n,t)=>n&&n+' '+t+(n===1?'':'s');
 return{n:burnt+broken+wiring,text:[c(broken,'broken part'),c(burnt,'burnt wire'),c(wiring,'wiring change')].filter(Boolean).join(', ')||'No faults yet'};
}
const healthy=s=>MIS.find(m=>m.id==='free').checks.every(([,f])=>f(s));
let srcOk=null;
// Whether the machine behaves as the original: both are put through the same presses, switch
// positions and tank levels, and every motor, valve and lamp must answer alike. How it is wired
// or programmed does not matter.
let refRun=null,wkKey='',wkOk=false;
function works(){
 const key=JSON.stringify([items.map(i=>[i.id,i.t,i.x,i.y,i.broken,i.o&&i.o.inv]),wires.map(w=>[w.a,w.b,w.burnt]),PROG.src,SIM.run]);
 if(key!==wkKey){wkKey=key;
  if(!refRun){const src=inflate(DBG.source),out=[];withBuild(src.items,src.wires,compile(DBG.source.prog),()=>exercise(src.items,true,v=>(out.push(v),true)));refRun={src:src.items,out}}
  let n=0;const now=items.map(i=>({...i,o:i.o&&{...i.o}}));
  wkOk=withBuild(now,wires,PROG,()=>exercise(refRun.src,SIM.run,v=>v===refRun.out[n++]))&&n===refRun.out.length}
 return wkOk;
}
function withBuild(its,ws,prog,job){
 const keep=[items,wires,V,AM,PROG];
 try{items=its;wires=ws;PROG=prog;V=validate();AM=amap();return job()}finally{[items,wires,V,AM,PROG]=keep}
}
function exercise(src,run,see){
 // The original's parts in this machine: the same one, or its replacement of the same type.
 const M=new Map(),left=new Set(items);
 for(const i of src){const j=items.find(x=>x.id===i.id&&x.t===i.t);if(j){M.set(i,j);left.delete(j)}}
 for(const i of src)if(!M.has(i)){const j=[...left].find(x=>x.t===i.t);if(j){M.set(i,j);left.delete(j)}}
 const outs=src.filter(i=>MACHINES.includes(i.t)||i.t==='lampG'||i.t==='lampR'),sels=src.filter(i=>i.t==='sel'),tanks=src.some(i=>i.t==='lvl')?src.filter(i=>i.t==='tank'):[];
 const devs=[...src.filter(i=>P[i.t].op),...tanks];
 if([...outs,...devs].some(i=>!M.has(i)))return false;
 let st,r;const look=()=>see((r.short?'!':'')+outs.map(i=>{const j=M.get(i);return r.mot[j.id]||(r.en[j.id]?1:0)}).join());
 // Seen soon after each change, and again once every timer has run out.
 const settle=()=>{for(let k=0;k<3;k++)r=step(st,100);if(!look())return false;r=step(st,6e5);r=step(st,100);return look()};
 const put=(d,v)=>{const j=M.get(d);if(d.t==='tank'){j.o=j.o||{};j.o.lv=v}else st.press[j.id]=v};
 const use=(d,last)=>{const on=st.press[M.get(d).id]?1:0;for(const v of d.t==='tank'?[2,98,2]:P[d.t].op==='m'||d.t==='estop'?[1,0]:last?[1-on,on]:[1-on]){put(d,v);if(!settle())return false}return true};
 const turns=[...devs.map(d=>[d]),...devs.flatMap(a=>devs.filter(b=>b!==a).map(b=>[a,b]))].slice(0,sels.length?80:160);
 for(const auto of sels.length?[1,0]:[0])for(const t of turns){
  st={press:{},q:{},m:{},tim:{},run};for(const k of tanks)put(k,50);for(const s of sels)put(s,auto);
  if(!settle())return false;
  for(let n=0;n<t.length;n++)if(!use(t[n],n===t.length-1))return false;
 }
 return true;
}
/** The one button for faults: the author burns or breaks what is selected, a player replaces it. */
function faultButton(){
 const b=$('fault'),w=wires.find(w=>w.id===selW),i=byId(sel),ok=!!(w||i&&BREAKS[i.t]);b.disabled=!ok;
 b.textContent=MAKE?(w?(w.burnt?'Undo the burn':'Burn wire'):ok?(i.broken?'Undo the break':'Break part'):'Burn or break'):w?'Replace wire':ok?'Replace part':'Replace';
}
function useFault(){
 const w=wires.find(w=>w.id===selW),x=w||byId(sel),f=w?'burnt':'broken';if(!x||(!w&&!BREAKS[x.t]))return;
 if(MAKE||x[f]){const was=x[f];push();x[f]=!was;sync();if(!MAKE)status(w?'The old wire was burnt through. The new one is in.':'The old part was broken. The new one is in.')}
 else status(w?'The old wire was fine: the fault is somewhere else.':'The old part was fine: the fault is somewhere else.');
}

/* ---------- host: free-build checks ---------- */
const MACHINES=['motor','conv','pump','valve'];
function allWired(){
 const on=new Set(wires.flatMap(w=>[w.a.split('.')[0],w.b.split('.')[0]]));
 return items.every(i=>!(kind(i.t)==='fld'||i.t==='cont'||i.t==='rel')||!P[i.t].ports.length||on.has(String(i.id)));
}
// Switches the PLC outputs on one at a time, then in pairs (for contacts in
// series), and sees which machines run. Not all at once: that would short an
// interlocked reversing pair. Tried at rest and with every NO contact closed.
let mdKey='',mdOk=false;
function machinesDriven(){
 const key=JSON.stringify([items.map(i=>[i.id,i.t,i.t==='term'||kind(i.t)==='jmp'?[i.x,i.y]:0]),wires.map(w=>[w.a,w.b,w.burnt]),items.filter(i=>i.broken).map(i=>i.id),[...AM.m],AM.cpu]);
 if(key!==mdKey){mdKey=key;mdOk=tryMachines()}
 return mdOk;
}
function tryMachines(){
 const ms=items.filter(i=>MACHINES.includes(i.t)),runs=(r,i)=>!!(i.t==='valve'?r.en:r.mot)[i.id];
 if(!ms.length)return false;
 const idle=solve({press:{},q:{}});
 if(ms.some(i=>runs(idle,i)||(i.t!=='valve'&&!idle.lab(i.id+'.PE')?.has('PE'))))return false;
 const outs=[];for(const[id,a]of AM.m)if(a.k==='Q')for(let c=0;c<8;c++)if(used(id+'.c'+c))outs.push('Q'+a.b+'.'+c);
 const closed=Object.fromEntries(items.filter(i=>['pb','sel','limit'].includes(i.t)).map(i=>[i.id,1])),left=new Set(ms);
 const attempt=(...qs)=>{for(const press of[{},closed]){const r=solve({press,q:Object.fromEntries(qs.map(q=>[q,true]))});if(!r.short)for(const i of left)if(runs(r,i))left.delete(i)}return!left.size};
 for(const q of outs)if(attempt(q))return true;
 for(let a=0;a<outs.length;a++)for(let b=a+1;b<outs.length;b++)if(attempt(outs[a],outs[b]))return true;
 return false;
}

/* ---------- snapping ---------- */
// host: car = ids of the parts carried along, gw = width of the part with the modules plugged in to its right
function snap(t,cx,cy,self,nb=true,car=[],gw=P[t].w){
 const d=P[t];let x=cx-d.w/2,y=cy-d.h/2,on=null;
 if(t==='lvl')for(const k of items)if(k.t==='tank'&&Math.abs(cx-(k.x+k.w))<45&&cy>=k.y&&cy<=k.y+k.h)return{x:k.x+k.w-8,y:clamp(Math.round(cy)-21,k.y+12-21,k.y+k.h-17-21),on:null};
 if(d.k==='dev'){
  let best=1e9;
  for(const r of items)if(kind(r.t)==='rail'&&r.id!==self){const dy=Math.abs(cy-(r.y+r.h/2));if(dy<d.h/2+20&&cx>=r.x-10&&cx<=r.x+r.w+10&&dy<best){best=dy;on=r}}
  if(on){
   const rc=on.y+on.h/2;y=rc-d.h/2;x=clamp(Math.round(x/G)*G,on.x,on.x+on.w-gw);
   if(nb){let bd=14,nx=null;
    for(const o of items)if(o.id!==self&&!car.includes(o.id)&&kind(o.t)==='dev'&&Math.abs(o.y+o.h/2-rc)<.5)
     for(const e of[o.x+o.w,o.x-gw]){const dd=Math.abs(x-e);if(dd<bd&&e>=on.x-.5&&e+gw<=on.x+on.w+.5){bd=dd;nx=e}}
    if(nx!==null)x=nx;}
   return{x,y,on};
  }
  x=Math.round(x/G)*G;y=Math.round(y/G)*G;
 }else if(d.k==='jmp'){let b=null,bd=1e9;for(const o of items)if(o.t==='term'){const oc=o.y+o.h/2;if(Math.abs(cy-oc)<o.h/2&&cx>=o.x-d.w&&cx<=o.x+o.w+d.w){const dd=Math.abs(o.x-(cx-d.w/2))+Math.abs(cy-oc)*.1;if(dd<bd){bd=dd;b=o}}}
  if(b)return{x:b.x,y:b.y+b.h/2-d.h/2,on:b};x=Math.round(x/G)*G;y=Math.round(y/G)*G;
 }else{x=Math.round(x/10)*10;y=Math.round(y/10)*10}
 const Z=d.k==='fld'?MA:PL;
 return{x:clamp(x,Z.x,Z.x+Z.w-gw),y:clamp(y,Z.y,Z.y+Z.h-d.h),on:null};
}

// host: the I/O modules plugged in to the right of a CPU, in order
function plugged(cpu){
 const l=[];let cur=cpu.x+cpu.w,f;
 while((f=items.find(i=>['di','dq','ai'].includes(i.t)&&!l.includes(i)&&Math.abs(i.x-cur)<1&&Math.abs(i.y+i.h/2-cpu.y-cpu.h/2)<1))){l.push(f);cur+=f.w}
 return l;
}

/* ---------- wires ---------- */
const portXY=k=>portAt(items,k);
const pname=k=>{const[id,n]=k.split('.'),i=byId(+id);if(!i)return'';const p=P[i.t].ports.find(p=>p[0]===n);return`${TAG.get(i.id)?TAG.get(i.id)+' ':''}${P[i.t].n}, ${p?p[3]:n}`};
function autoCol(a,b,list){const r=k=>{const[id,n]=k.split('.'),it=(list||items).find(i=>i.id===+id);if(it&&P[it.t].wc)return P[it.t].wc;return/^(c\d|BK|11|12|13|14)$/.test(n)?6:/^(p1|p2|L\+|BN|X1|A1)$/.test(n)?1:/^(m1|m2|M|BU|X2|A2)$/.test(n)?2:n==='PE'?5:n==='N'?4:/^(L[123]?|[1-6]|U|V|W)$/.test(n)?3:0};const x=r(a),y=r(b);return x===6||y===6?6:x||y||6}
const used=k=>wires.some(w=>w.a===k||w.b===k);
const busyMsg=k=>`<span class="e">${pname(k)} already has a wire.</span> One wire per screw: to branch, run it to a distribution block, or to a row of terminals bridged with a jumper bar.`;
function addWire(a,b){
 if(a===b)return false;
 const u=used(a)?a:used(b)?b:null;if(u){status(busyMsg(u));return false}
 push();wires.push({id:wid++,a,b,c:wcol||autoCol(a,b)});selW=null;sync();return true;
}
const labCol=s=>!s?'#ffffff':s.has('P24')&&s.has('M0')?'#ff2a1a':s.has('P24')?'#d8262b':s.has('M0')?'#1f5fd1':[...s].some(x=>/^L/.test(x))?'#7b4a2a':s.has('N')?'#4aa8ee':s.has('PE')?'#17a046':'#ffffff';
let wsig='';const wcache=new Map(); // host: keyed wire layer, see dom-patch.ts
function drawWires(force){
 let sig=mode+'|'+selW+'|'+wStart+'|'+(R?[...R.scw].join():'')+items.filter(v=>v.t==='valve'||v.t==='pump').map(v=>JSON.stringify(v.o)+(FLOW[v.id]?1:0)).join('|');
 const pts=[];
 if(mode==='wire')for(const i of items)for(const p of P[i.t].ports){const k=i.id+'.'+p[0],c=labCol(R&&R.lab(k));pts.push([k,i.x+p[1],i.y+p[2],c]);sig+=c[1]+c[3]}
 if(!force&&sig===wsig)return;wsig=sig;
 const pc=[];
 for(const v of items)if((v.t==='valve'||v.t==='pump')&&v.o){const on=FLOW[v.id];for(const{end:k,d}of pipePaths(items,v))
  pc.push(['p'+v.id+k,`<g><path d="${d}" fill="none" stroke="#3d454c" stroke-width="11" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${on?'#4fb0ff':'#8d959b'}" stroke-width="6" stroke-linejoin="round"${on?' stroke-dasharray="10 6"':''}/></g>`])}
 for(const w of wires){const d=wirePath(items,w);if(!d)continue;const col=WC[w.c][1];
  pc.push(['w'+w.id,`<g class="w${selW===w.id?' on':''}${MAKE&&w.burnt?' burnt':''}${R&&R.scw.has(w.id)?' sc':''}" data-w="${w.id}"><path class="wo" d="${d}"/><path class="wc" d="${d}" stroke="${col}"/>${w.c===5?`<path class="wc" d="${d}" stroke="#ffd200" stroke-dasharray="7 7" stroke-width="1.6"/>`:''}<path class="wh" d="${d}"/></g>`])}
 const U=new Set();wires.forEach(w=>{U.add(w.a);U.add(w.b)});
 for(const[k,x,y,c]of pts)pc.push(['k'+k,`<g><circle class="pt${wStart===k?' st':''}${U.has(k)?' used':''}" data-k="${k}" cx="${x}" cy="${y}" r="5.5" fill="${c}"/>`+(U.has(k)?`<circle cx="${x}" cy="${y}" r="2.2" fill="#111" pointer-events="none"/>`:'')+'</g>']);
 renderKeyed(wg,wcache,pc);
}

/* ---------- connection check ---------- */
const SRC={pb:['13','14'],sel:['13','14'],limit:['13','14'],pbs:['11','12'],estop:['11','12'],prox:['BK'],lvl:['BK'],photo:['BK'],rel:['11','14'],cont:['13','14']};
const LOAD={cont:['A1','A2'],rel:['A1','A2'],valve:['A1','A2'],lampG:['X1','X2'],lampR:['X1','X2']};
function wiringCheck(){
 const WP=new Set();wires.forEach(w=>{WP.add(w.a);WP.add(w.b)});
 const net=k=>SU?PN.get(SU.find(k))||[]:[],typ=k=>{const i=byId(+k.split('.')[0]);return i?[i.t,k.split('.')[1]]:[]};
 const isSrc=k=>{const[t,n]=typ(k);return!!(SRC[t]&&SRC[t].includes(n))},isLoad=k=>{const[t,n]=typ(k);return!!(LOAD[t]&&LOAD[t].includes(n))};
 const isRelay=k=>isSrc(k)&&['rel','cont'].includes(typ(k)[0]),isDQ=k=>{const[t,n]=typ(k);return t==='dq'&&/^c/.test(n)},isDI=k=>{const[t,n]=typ(k);return t==='di'&&/^c/.test(n)};
 const out=[];
 for(const i of items){
  const P_=P[i.t],e=[],w=[],ok=[],id=i.id,k=n=>id+'.'+n,wd=n=>WP.has(k(n)),pot=n=>(R&&R.lab(k(n)))||new Set();
  const ph=n=>[...pot(n)].filter(x=>/^L[123]$/.test(x)),any=P_.ports.some(p=>wd(p[0]));
  if(!P_.ports.length)continue;
  const dbl=P_.ports.filter(p=>wires.filter(x=>x.a===k(p[0])||x.b===k(p[0])).length>1).map(p=>p[3]);
  if(dbl.length){out.push({id,l:2,m:[`Two or more wires on one screw (${dbl.join(', ')}): use a distribution block to branch.`]});continue}
  if(P_.wc){const n=P_.ports.filter(p=>wd(p[0])).length;if(n)out.push({id,l:n===1?1:0,m:n===1?['Only one wire: the block distributes nothing yet.']:[]});continue}
  if(i.t==='term'){const g=items.filter(j=>kind(j.t)==='jmp'&&jTerms(j).includes(i)).flatMap(jTerms);if(g.length>1){const n=wires.filter(x=>g.some(t=>x.a.startsWith(t.id+'.')||x.b.startsWith(t.id+'.'))).length;if(n)out.push({id,l:n===1?1:0,m:n===1?['Bridged by a jumper bar, but the group has only one wire: it shares nothing.']:[]});continue}}
  if(['term','pe','fuse'].includes(i.t)){const a=wd(P_.ports[0][0]),b=wd(P_.ports[1][0]);if(a!==b)out.push({id,l:1,m:['Only one side is wired; the terminal passes nothing on.']});else if(a)out.push({id,l:0,m:[]});continue}
  if(!any&&i.t!=='ai'){out.push({id,open:true,l:['di','dq'].includes(i.t)&&!AM.m.has(id)?2:1,m:[['di','dq'].includes(i.t)&&!AM.m.has(id)?'Not plugged in right of the CPU, so it has no address.':'Not wired yet.']});continue}
  const coil=(a,b,what)=>{const ra=pot(a).has('M0'),rb=pot(b).has('M0');
   if(!wd(a)&&!wd(b))return w.push(`${what} ${a}/${b} not wired.`);
   if(!ra&&!rb)e.push(`${what} return not on 0 V: connect ${b} to the power supply −.`);
   const plus=ra?b:a;if(!net(k(plus)).some(x=>isDQ(x)||isSrc(x))&&!pot(plus).has('P24'))w.push(`${plus} is not driven by a PLC output or a contact.`)};
  const contact=(a,b)=>{if(!wd(a)||!wd(b))return e.push(`Terminal ${!wd(a)?a:b} not wired.`);
   if(!pot(a).has('P24')&&!pot(b).has('P24'))w.push('No +24 V reaches this contact: one side goes to the power supply +.');
   if(![a,b].some(n=>net(k(n)).some(isDI)))w.push('Not wired to a PLC input.')};
  switch(i.t){
   case'feed':if(!['L1','L2','L3'].some(wd))w.push('Phases L1–L3 feed nothing.');if(!wd('PE'))w.push('PE not distributed.');break;
   case'main':{['1','3','5'].forEach((n,j)=>{if(!wd(n))e.push(`Input ${n} not wired: connect feed L${j+1}.`);else if(ph(n).length!==1)e.push(`Input ${n} has no phase.`)});
    const s=['1','3','5'].map(n=>ph(n)[0]).filter(Boolean);if(s.length===3&&new Set(s).size<3)e.push('Inputs need three different phases.');
    if(!['2','4','6'].some(wd))w.push('Outputs 2, 4, 6 feed nothing.');break}
   case'mcb':if(!wd('1'))e.push('Input 1 not wired.');else if(!ph('1').length)e.push('Input 1 has no phase.');if(!wd('2'))w.push('Output 2 feeds nothing.');break;
   case'psu':if(!wd('L'))e.push('L not wired: feed it from a phase, such as main breaker 2.');else if(!ph('L').length)e.push('L has no phase.');
    if(!wd('N'))e.push('N not wired: take it from the mains feed N.');else if(!pot('N').has('N'))e.push('N is not on neutral.');
    if(!wd('PE'))w.push('PE not connected.');if(!wd('p1')&&!wd('p2'))w.push('+24 V output is not used.');if(!wd('m1')&&!wd('m2'))w.push('0 V output is not used.');break;
   case'cpu':if(!wd('L+'))e.push('L+ not wired: connect the power supply +.');else if(!pot('L+').has('P24'))e.push('L+ has no +24 V.');
    if(!wd('M'))e.push('M not wired: connect the power supply −.');else if(!pot('M').has('M0'))e.push('M is not on 0 V.');
    if(AM.cpu&&AM.cpu!==id)w.push('A second CPU: only the first one on a rail runs.');break;
   case'di':case'dq':{if(!AM.m.has(id)){e.push('Not plugged in right of the CPU, so it has no address.');break}
    const a=AM.m.get(id);for(let c=0;c<8;c++){if(!wd('c'+c))continue;const n=net(k('c'+c)),ad=a.k+a.b+'.'+c;
     if(i.t==='di'){if(!n.some(isSrc))w.push(`${ad}: no switch, button or sensor output on this channel.`)}
     else{const L=n.filter(isLoad);if(!L.length&&!n.some(isRelay))w.push(`${ad}: drives no coil, lamp or valve.`);
      for(const x of L){const[t,nm]=typ(x),o=LOAD[t].find(q=>q!==nm),lb=R&&R.lab(x.split('.')[0]+'.'+o);if(!lb||!lb.has('M0'))w.push(`${ad}: ${TAG.get(+x.split('.')[0])||P[t].n} ${o} is not on 0 V.`)}}}
    break}
   case'cont':coil('A1','A2','Coil');{const fed=['1','3','5'].filter(wd);if(!fed.length)w.push('Main contacts 1, 3, 5 are not fed.');else{const s=['1','3','5'].map(n=>ph(n)[0]);if(s.some(x=>!x)||new Set(s).size<3)e.push('Contacts 1, 3, 5 need three different phases.')}
    if(fed.length&&!['2','4','6'].some(wd))w.push('Outputs 2, 4, 6 drive nothing.');}break;
   case'rel':coil('A1','A2','Coil');break;
   case'lampG':case'lampR':coil('X1','X2','Lamp');break;
   case'valve':coil('A1','A2','Coil');break;
   case'pb':case'sel':case'limit':contact('13','14');break;
   case'pbs':case'estop':contact('11','12');break;
   case'prox':case'photo':case'lvl':if(i.t==='lvl'&&!tankOf(i))w.push('Not on a tank wall: drag it onto the right-hand wall of a tank.');if(!wd('BN'))e.push('BN not wired: connect +24 V.');else if(!pot('BN').has('P24'))e.push('BN has no +24 V.');
    if(!wd('BU'))e.push('BU not wired: connect 0 V.');else if(!pot('BU').has('M0'))e.push('BU is not on 0 V.');
    if(!wd('BK'))e.push('Output BK not wired.');else if(!net(k('BK')).some(isDI))w.push('Output BK is not on a PLC input.');break;
   case'pump':if(!pEnds(i).some(Boolean))w.push('Not piped to a tank: select it and choose its suction and discharge.');/* falls through */
   case'motor':case'conv':{const m=['U','V','W'].filter(n=>!wd(n));if(m.length)e.push(`${m.join(', ')} not wired.`);
    else if(!['U','V','W'].every(n=>net(k(n)).some(x=>{const[t,nm]=typ(x);return t==='cont'&&['2','4','6'].includes(nm)})))w.push('Not switched by a contactor: it would run whenever the breaker is on.');
    if(!wd('PE'))w.push('PE not connected.');break}
  }
  out.push({id,l:e.length?2:w.length?1:0,m:[...e,...w]});
 }
 if(R&&R.short)out.unshift({id:null,l:2,m:['Short circuit: '+R.shortWhat+'.']});
 return out;
}
let cksig='';
function drawChecks(){
 CK=wiringCheck();const n=[0,0,0];CK.forEach(c=>n[c.l]++);
 const nm=id=>id==null?'Cabinet':((TAG.get(id)?TAG.get(id)+' ':'')+P[byId(id).t].n);
 const rows=[...CK].sort((a,b)=>b.l-a.l).map(c=>`<button type="button" data-id="${c.id??''}"><span class="dot ${['g','a','r'][c.l]}"></span><span><b>${nm(c.id)}</b>${c.m.length?c.m.map(x=>`<span>${x}</span>`).join(''):'<span>Connected correctly.</span>'}</span></button>`).join('');
 const sum=CK.length?`<b>${n[2]}</b> error${n[2]===1?'':'s'} · <b>${n[1]}</b> warning${n[1]===1?'':'s'} · <b>${n[0]}</b> OK`:'Place and wire some parts to check them.';
 const sg=sum+rows;if(sg!==cksig){cksig=sg;$('wsum').innerHTML=sum;$('wchk').innerHTML=rows}
}
let infsig='';
function drawInfo(){
 const i=byId(sel),t=i?i.t:tool;let h;
 if(!t)h=`<h2>Selected part</h2><p class="m">Select a part on the plate or in the machine diagram${VIEW||MAKE?'':', or pick one in the toolbar,'} to see what it does and how ${VIEW?'it is wired':'to wire it'}.</p>`;
 else{
  const d=P[t],[what,how]=INFO[t]||['',''];
  h=`<h2>${i?'Selected part':'Placing'}</h2><strong>${i&&TAG.get(i.id)?TAG.get(i.id)+' ':''}${d.n}</strong>${i&&FA.get(i.id)?`<span class="m">${FA.get(i.id).join(' ')}</span>`:''}${i&&AM.m.get(i.id)?`<span class="m">address ${AM.m.get(i.id).k+AM.m.get(i.id).b}.0–.7</span>`:''}<h3>What it is for</h3><p>${what}</p><h3>How to connect it</h3><p>${how}</p>`;
  if(i&&d.ports.length){
   h+='<h3>Terminals now</h3><div class="pins">'+d.ports.map(p=>{const k=i.id+'.'+p[0],o=wires.filter(w=>w.a===k||w.b===k).map(w=>pname(w.a===k?w.b:w.a));const lb=R&&R.lab(k),c=labCol(lb);
    return`<div><span class="dot" style="background:${c==='#ffffff'?'#555':c}"></span><span>${p[3]}</span><span class="${o.length?'':'u'}">${o.length?o.join('; '):'not wired'}</span></div>`}).join('')+'</div>';
   const ck=CK.find(c=>c.id===i.id);if(ck)h+='<div class="iss">'+(ck.m.length?ck.m.map(m=>`<div class="l${ck.l}">${m}</div>`).join(''):'<div class="l0">Connected correctly.</div>')+'</div>';
  }
  if(i&&d.k==='jmp'){const t=jTerms(i);h+=`<h3>Bridging now</h3><p>${t.length?t.length+' terminal'+(t.length>1?'s':'')+' joined into one potential.':'Nothing: drop it onto a row of terminals.'}</p>`}
  if(i&&V.prob.get(i.id))h+=`<div class="iss"><div class="l2">Mounting: ${V.prob.get(i.id).join(', ')}.</div></div>`;
 }
 if(h!==infsig){infsig=h;$('infoTop').innerHTML=h}
 drawProps();
}

let propSig='';
function drawProps(){
 if(VIEW)return; // host: settings are for building
 if(MAKE){const i=byId(sel),h=i&&BREAKS[i.t]?`<div class="iss"><div class="l${i.broken?2:0}">${i.broken?'Broken.':'If you break it:'} ${BREAKS[i.t]}</div></div>`:'';if(h!==propSig){propSig=h;$('props').innerHTML=h}return}
 const i=byId(sel),key=i&&i.o&&['tank','valve','lvl','pump'].includes(i.t)?i.id+'|'+i.t+'|'+items.filter(x=>x.t==='tank').map(x=>x.id).join():'',el=$('props');
 if(key!==propSig){propSig=key;let h='';
  if(key&&i.t==='tank')h='<h3>Settings</h3><label class="pl" for="pr-lv">Level <output id="pr-lvo"></output></label><input type="range" id="pr-lv" min="0" max="100" step="1"><label class="pl" for="pr-out">Constant outflow to consumers <output id="pr-outo"></output></label><input type="range" id="pr-out" min="0" max="10" step="0.5"><p class="m" id="pr-links"></p>';
  if(key&&i.t==='valve'){const opts='<option value="">Nothing (open supply or drain)</option>'+items.filter(x=>x.t==='tank').map(x=>{const n=TAG.get(x.id)||'Tank';return'<option value="'+x.id+':top">'+n+' top: fills it</option><option value="'+x.id+':bottom">'+n+' bottom: empties it</option>'}).join('');
   h='<h3>Settings</h3><label class="pl" for="pr-ea">End A (left) piped to</label><select id="pr-ea">'+opts+'</select><label class="pl" for="pr-eb">End B (right) piped to</label><select id="pr-eb">'+opts+'</select><p class="m" id="pr-vd"></p><label class="pl" for="pr-rt">Flow while open <output id="pr-rto"></output></label><input type="range" id="pr-rt" min="1" max="25" step="1">'}
  if(key&&i.t==='pump'){const tk=items.filter(x=>x.t==='tank').map(x=>[x.id,TAG.get(x.id)||'Tank']);
   h='<h3>Settings</h3><label class="pl" for="pr-ea">Suction, end A (left), from</label><select id="pr-ea"><option value="">A well (unlimited supply)</option>'+tk.map(([id,n])=>'<option value="'+id+':bottom">'+n+' bottom</option>').join('')+'</select><label class="pl" for="pr-eb">Discharge, end B (top right), into</label><select id="pr-eb"><option value="">The drain</option>'+tk.map(([id,n])=>'<option value="'+id+':top">'+n+' top</option>').join('')+'</select><p class="m" id="pr-vd"></p><label class="pl" for="pr-rt">Flow while running <output id="pr-rto"></output></label><input type="range" id="pr-rt" min="1" max="25" step="1">'}
  if(key&&i.t==='lvl')h='<h3>Settings</h3><p id="pr-pt"></p><label class="pl" for="pr-inv">Output BK is on when the liquid is</label><select id="pr-inv"><option value="0">At or above the switch point (high level)</option><option value="1">Below the switch point (low level)</option></select>';
  el.innerHTML=h;
 }
 if(!key)return;const ae=document.activeElement;
 if(i.t==='tank'){const lv=$('pr-lv'),o=$('pr-out');if(ae!==lv)lv.value=Math.round(i.o.lv);if(ae!==o)o.value=i.o.out||0;$('pr-lvo').textContent=Math.round(i.o.lv)+' %';$('pr-outo').textContent=(i.o.out||0)+' %/s';
  const L=[...items.filter(v=>v.t==='pump'&&v.o).flatMap(v=>[v.o.a,v.o.b].filter(e=>e&&e.tk===i.id).map(e=>(TAG.get(v.id)||'')+(e.at==='top'?' pumps into its top':' pumps out of its bottom')+(FLOW[v.id]?' (pumping now)':''))),...items.filter(v=>v.t==='valve'&&v.o).flatMap(v=>[v.o.a,v.o.b].filter(e=>e&&e.tk===i.id).map(e=>(TAG.get(v.id)||'')+(e.at==='top'?' fills it from the top':' empties it from the bottom')+(FLOW[v.id]?' (flowing now)':''))),...items.filter(x=>x.t==='lvl'&&tankOf(x)===i).map(x=>(TAG.get(x.id)||'')+' switches at '+Math.round(lpoint(x,i))+' %')];
  $('pr-links').textContent=L.length?L.join('. ')+'.':'Nothing linked yet. Select a valve to pipe it here, or drag a level switch onto the right-hand wall.'}
 if(i.t==='pump'){const ea=$('pr-ea'),eb=$('pr-eb'),r=$('pr-rt'),ev=e=>e?e.tk+':'+e.at:'';if(ae!==ea)ea.value=ev(i.o.a);if(ae!==eb)eb.value=ev(i.o.b);if(ae!==r)r.value=i.o.rt;$('pr-rto').textContent=i.o.rt+' %/s';$('pr-vd').textContent=pdesc(i)+(FLOW[i.id]?' Pumping now.':R&&R.mot[i.id]?' Running, but nothing to move.':'')}
 if(i.t==='valve'){const ea=$('pr-ea'),eb=$('pr-eb'),r=$('pr-rt'),ev=e=>e?e.tk+':'+e.at:'';if(ae!==ea)ea.value=ev(i.o.a);if(ae!==eb)eb.value=ev(i.o.b);if(ae!==r)r.value=i.o.rt;$('pr-rto').textContent=i.o.rt+' %/s';$('pr-vd').textContent=vdesc(i)+(FLOW[i.id]?' Flowing now.':'')}
 if(i.t==='lvl'){const t=tankOf(i),s=$('pr-inv');$('pr-pt').innerHTML=t?'On tank <b>'+(TAG.get(t.id)||'')+'</b>, switch point <b>'+Math.round(lpoint(i,t))+' %</b> (liquid now '+Math.round(t.o.lv)+' %). Drag it up or down the wall to move the point.':'<span style="color:var(--bad)">Not on a tank.</span> Drag it onto the right-hand wall of a tank; the height where you drop it is the switch point.';if(ae!==s)s.value=i.o.inv?'1':'0'}
}

/* ---------- render ---------- */
function statics(){
 TAG=new Map();const cnt={};
 for(const i of items){const t=P[i.t].tg;if(t){cnt[t]=(cnt[t]||0)+1;TAG.set(i.id,t+cnt[t])}}
 const U=uf();for(const w of wires)U.uni(w.a,w.b);for(const[a,b]of jLinks())U.uni(a,b);for(const i of items){const L=P[i.t].L;if(L)for(const[a,b]of L)U.uni(i.id+'.'+a,i.id+'.'+b)}
 const rootA=new Map();SU=U;PN=new Map();
 for(const i of items)for(const p of P[i.t].ports){const k=i.id+'.'+p[0],r=U.find(k);if(!PN.has(r))PN.set(r,[]);PN.get(r).push(k)}
 for(const[id,a]of AM.m)if(a.k!=='IW')for(let c=0;c<8;c++){const r=U.find(id+'.c'+c);if(!rootA.has(r))rootA.set(r,[]);rootA.get(r).push(a.k+a.b+'.'+c)}
 FA=new Map();CHT=new Map();
 for(const i of items)if(kind(i.t)==='fld'||i.t==='rel'||i.t==='cont')for(const p of P[i.t].ports){const as=rootA.get(U.find(i.id+'.'+p[0]));if(as)for(const a of as){
  if(!FA.has(i.id))FA.set(i.id,[]);if(!FA.get(i.id).includes(a))FA.get(i.id).push(a);
  if(!CHT.has(a))CHT.set(a,[]);const nm=(TAG.get(i.id)||'')+' '+P[i.t].n;if(!CHT.get(a).includes(nm))CHT.get(a).push(nm)}}
}
function sync(){
 V=validate();AM=amap();statics();
 const ids=new Set(items.map(i=>i.id));
 for(const[id,el]of els)if(!ids.has(id)){el.remove();els.delete(id)}
 for(const i of items){
  let el=els.get(i.id);const k=kind(i.t);
  if(!el){el=document.createElement('div');el.className='it';el.dataset.id=i.id;el.innerHTML=svg(i.t,i.w,i.h)+(k==='fld'?'<span class="tg"></span>':'');el._vs=undefined;world.insertBefore(el,$('wl'));els.set(i.id,el)}
  const pr=V.prob.get(i.id);
  el.style.cssText=`left:${i.x}px;top:${i.y}px;width:${i.w}px;height:${i.h}px;z-index:${k==='rail'?1:k==='duct'?2:k==='jmp'?4:3}`;
  el.classList.toggle('r',k==='rail'||k==='duct'||k==='jmp');el.classList.toggle('f',k==='fld');el.classList.toggle('lv',i.t==='lvl');el.classList.toggle('op',!!P[i.t].op);
  el.classList.toggle('bad',!!pr);el.classList.toggle('broken',MAKE&&!!i.broken);el.classList.toggle('sel',sel===i.id);
  el.title=(TAG.get(i.id)?TAG.get(i.id)+' ':'')+P[i.t].n+(pr?': '+pr.join(', '):'');
  if(k==='fld')el.lastChild.textContent=(TAG.get(i.id)||'')+((FA.get(i.id)||[]).length?' · '+FA.get(i.id).join(' '):'');
 }
 R=solve(SIM);paint();drawWires(true);panel();status();save();
}
function vstate(i){
 const r=R;switch(i.t){
  case'psu':return r.psu[i.id]?1:0;
  case'cpu':return r.cpu[i.id]?(i.id!==AM.cpu?'err':SIM.run&&PROG.fn?'run':'stop'):0;
  case'di':return r.di[i.id]||0;case'dq':return r.dq[i.id]||0;
  case'rel':case'cont':case'valve':case'lampG':case'lampR':return r.en[i.id]?1:0;
  case'motor':case'conv':case'pump':return r.mot[i.id]||0;
  case'pb':case'pbs':case'estop':case'sel':case'limit':return SIM.press[i.id]?1:0;
  case'tank':return i.o?Math.round(i.o.lv):50;
  case'lvl':{const t=tankOf(i),wet=t&&t.o&&t.o.lv>=lpoint(i,t);return(wet?1:0)+(r.sp[i.id]&&lvlOut(i)?2:0)}
  case'prox':case'photo':return(SIM.press[i.id]?1:0)+(r.sp[i.id]&&SIM.press[i.id]?2:0);
 }}
let iosig='',shortT=-Infinity;
function paint(){
 if(!R)return;
 for(const i of items){const el=els.get(i.id);if(!el)continue;const v=vstate(i);if(v===undefined||el._vs===v)continue;el._vs=v;
  morph(el.querySelector('svg'),svg(i.t,i.w,i.h,0,'none',v)); // host: patch in place, no flicker
  if(i.t==='motor'||i.t==='conv'||i.t==='pump'){el.classList.toggle('run',!!v);el.classList.toggle('rev',v<0)}}
 // host: held for 400 ms after a short clears, so one that comes and goes between ticks does not blink.
 const al=$('alarm');if(R.short){shortT=Date.now();al.textContent='Short circuit: '+R.shortWhat+(VIEW?'.':'. Fix the highlighted wires.')}al.style.display=R.short||Date.now()-shortT<400?'block':'none';
 const cpu=AM.cpu&&byId(AM.cpu),on=cpu&&R.cpu[cpu.id];
 const ps=!items.some(i=>i.t==='cpu')?'No CPU in the cabinet':!cpu?'CPU not on a DIN rail':!on?'<span class="dot r"></span>'+(cpu.broken&&R.lab(cpu.id+'.L+')?.has('P24')&&R.lab(cpu.id+'.M')?.has('M0')?'CPU has 24 V but does not start':'CPU has no 24 V (wire L+ and M)'):!PROG.fn?'<span class="dot a"></span>No valid program loaded':SIM.run?`<span class="dot g"></span><b>RUN</b> · ${PROG.n} statement${PROG.n===1?'':'s'}`:'<span class="dot a"></span><b>STOP</b>';
 $('runbtn').textContent=SIM.run?'Switch to STOP':'Switch to RUN';
 let io='';
 for(const[id,a]of AM.m){if(a.k==='IW')continue;const b=(a.k==='I'?R.di[id]:R.dq[id])||'';for(let c=0;c<8;c++){const ad=a.k+a.b+'.'+c,who=CHT.get(ad);io+=`<div><code>${ad}</code><span class="${who?'':'u'}">${who?who.join(', '):'free'}</span><span class="dot${b[c]==='1'?(a.k==='I'?' g':' a'):''}"></span></div>`}}
 if(!io)io='<p>Plug DI and DQ modules in directly to the right of a mounted CPU to get I/O addresses.</p>';
 const sg=ps+'|'+io;if(sg!==iosig){iosig=sg;$('plcst').innerHTML=ps;$('iol').innerHTML=io}
 drawWires();drawChecks();drawInfo();
}

// host: stars grade workmanship by the connection check: 3 nothing to improve, 2 only warnings, 1 errors or parts left unwired.
function grade(){
 const n=(c,w)=>c+' '+w+(c===1?'':'s'),err=CK.filter(c=>c.l===2).length,open=CK.filter(c=>c.open&&c.l<2).length,warn=CK.filter(c=>c.l===1&&!c.open).length;
 if(err||open)return{st:1,why:`The connection check finds ${[err&&n(err,'error'),open&&n(open,'unwired part')].filter(Boolean).join(' and ')}. Put that right for more stars.`};
 return warn?{st:2,why:`Working, but the connection check has ${n(warn,'warning')}. Clear ${warn===1?'it':'them'} for three stars.`}:{st:3,why:'Clean work: the connection check finds nothing to improve.'};
}
function panel(){
 if(drag||VIEW)return;
 const M=mis(),s=ctx();if(MAKE&&srcOk===null)srcOk=healthy(s);
 const res=M.checks.map(([l,f])=>[l,!!f(s)]),done=res.filter(r=>r[1]).length;
 const{st,why}=grade();
 $('checks').innerHTML=res.map(([l,ok])=>`<li class="${ok?'ok':''}"><i>${ok?'✓':''}</i><span>${l}</span></li>`).join('');
 const v=$('verdict'),win=done===res.length;reportPass(M,win,st);
 v.classList.toggle('win',win);
 if(win&&DBG)v.innerHTML=MAKE?`<strong>Ready to publish</strong>${faults().text}.`:'<strong>Repaired</strong>The machine does everything it should again.';
 else if(win){
  const nx=MIS[MIS.indexOf(M)+1];
  v.innerHTML=`<strong>Passes inspection</strong><span class="st">${'★'.repeat(st)}${'☆'.repeat(3-st)}</span><br>${why}`+(nx&&nx.id!=='free'&&!nx.ex?`<br><button class="btn" type="button" data-next="${nx.id}">Next: ${nx.name.replace(/^Mission \d+: /,'')}</button>`:'');
 }else v.innerHTML=`<strong>${done} of ${res.length} checks</strong>${MAKE?faults().text+'.':DBG?'Find the faults and repair them.':'Finish the list to pass inspection.'}`;
 const cnt={};items.forEach(i=>cnt[i.t]=(cnt[i.t]||0)+1);
 const rows=Object.keys(P).filter(t=>cnt[t]).map(t=>`<div><span>${cnt[t]}×</span><span>${P[t].n}</span></div>`);
 if(wires.length)rows.push(`<div><span>${wires.length}×</span><span>Wire</span></div>`);
 $('bom').innerHTML=rows.length?rows.join(''):'<p>Nothing placed yet.</p>';
}
function status(t){
 const s=$('status'),i=byId(sel);if(DBG)faultButton();
 if(t)s.innerHTML=t;
 else if(mode==='wire')s.innerHTML=wStart?`Wiring from <b>${pname(wStart)}</b>. Click another screw to connect; Esc cancels.`:selW?'Wire selected. Delete removes it.':'Click a screw terminal, then another, to run a wire. Click a wire to select it.';
 else if(mode==='op')s.innerHTML='Hold push buttons, click switches, the e-stop and sensors in the machine diagram to operate them.';
 else if(tool)s.innerHTML=`Placing <b>${P[tool].n}</b>. Click ${kind(tool)==='fld'?'the machine diagram':'the mounting plate'} to drop one; Esc to stop.`;
 else if(i){const pr=V.prob.get(i.id);s.innerHTML=`<b>${(TAG.get(i.id)||'')+' '+P[i.t].n}</b> · `+(pr?`<span class="e">${pr.join(', ')}</span>`:kind(i.t)==='dev'?'clipped on a DIN rail':kind(i.t)==='fld'?'in the machine diagram':'fixed to the plate')}
 else s.textContent='Pick a part in the toolbar to place it, or drag a placed part to move it.';
}

function save(){if(VIEW)return;S.saves[S.mid]={items:items.map(({id,t,x,y,o,broken})=>({id,t,x,y,o,...(broken?{broken}:{})})),wires:wires.map(({burnt,...w})=>burnt?{...w,burnt}:w),prog:$('prog').value,run:SIM.run};host.save(S.mid,S.saves[S.mid])}
function push(){undo.push(JSON.stringify({items,wires}));if(undo.length>80)undo.shift()}
// Puts the tool down without sync(), whose save() would write the build being replaced over the new one.
function dropTool(){tool=null;for(const b of root.querySelectorAll('.tool'))b.setAttribute('aria-pressed','false');world.classList.remove('placing');showGhost(null,{})}
function setTool(t){tool=t;for(const b of root.querySelectorAll('.tool'))b.setAttribute('aria-pressed',b.dataset.t===tool);world.classList.toggle('placing',!!tool);if(!tool)showGhost(null,{});else{sel=null;if(mode!=='build')setMode('build')}sync()}
function setMode(m){mode=m;wStart=null;selW=null;rub.style.display='none';
 root.querySelectorAll('.seg button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.m===m));
 root.classList.toggle('mode-wire',m==='wire');root.classList.toggle('mode-op',m==='op');
 if(m!=='build'&&tool){tool=null;for(const b of root.querySelectorAll('.tool'))b.setAttribute('aria-pressed','false');world.classList.remove('placing');showGhost(null,{})}
 drawWires(true);status();
}
function loadProg(){PROG=compile($('prog').value);PROG.src=$('prog').value;SIM.q={};SIM.m={};SIM.tim={};const e=$('perr');e.classList.toggle('e',!!PROG.errs.length);e.textContent=PROG.errs.length?PROG.errs.join('\n'):`Loaded, ${PROG.n} statement${PROG.n===1?'':'s'}.`}
// host: a save's parts and wires as the engine holds them.
function inflate(sv){
 const items=(sv.items||[]).filter(r=>P[r.t]).map(r=>({id:r.id,t:r.t,x:+r.x,y:+r.y,w:P[r.t].w,h:P[r.t].h,o:r.t==='valve'||r.t==='pump'?vnorm(r.o):r.o?{...r.o}:defO(r.t),...(r.broken&&DBG?{broken:true}:{})}));
 const ids=new Set(items.map(i=>i.id));
 return{items,wires:(sv.wires||[]).filter(w=>ids.has(+w.a.split('.')[0])&&ids.has(+w.b.split('.')[0])).map(w=>({id:w.id,a:w.a,b:w.b,c:w.c|0,...(w.burnt&&DBG?{burnt:true}:{})}))};
}
function load(mid){
 S.mid=mid;const sv=S.saves[mid]||START[mid]||{items:[]};
 ({items,wires}=inflate(sv));
 nid=items.reduce((a,i)=>Math.max(a,i.id),0)+1;wid=wires.reduce((a,w)=>Math.max(a,w.id),0)+1;undo=[];sel=null;selW=null;drag=null;wStart=null;
 SIM={press:{},q:{},m:{},tim:{},run:sv.run!==false};
 $('prog').value=sv.prog??START[mid]?.prog??DEFPROG;loadProg();
 for(const el of els.values())el.remove();els.clear();
 $('mission').value=mid;const M=mis();$('brief').textContent=M.brief;$('tagm').textContent=M.name.split(':')[0];
 sync();
}

/* ---------- interaction ---------- */
function pt(e){const r=world.getBoundingClientRect(),x=(e.clientX-r.left)/scale,y=(e.clientY-r.top)/scale;const inz=Z=>x>=Z.x&&x<=Z.x+Z.w&&y>=Z.y&&y<=Z.y+Z.h;return{x,y,in:x>=0&&x<=WW&&y>=0&&y<=WH,zone:inz(MA)?'m':inz(PL)?'p':null}}
function showGhost(t,p){
 if(!t||!p.zone||(kind(t)==='fld')!==(p.zone==='m')){ghost.style.display='none';gpos=null;return}
 const d=P[t];if(ghost.dataset.t!==t){ghost.dataset.t=t;ghost.innerHTML=svg(t,d.w,d.h)}
 gpos=snap(t,p.x,p.y,null);
 ghost.style.cssText=`display:block;left:${gpos.x}px;top:${gpos.y}px;width:${d.w}px;height:${d.h}px`;
 ghost.className='it '+((d.k==='dev'||d.k==='jmp')&&!gpos.on?'bad':'ok');
}
function place(t,p){showGhost(t,p);if(!gpos)return;push();items.push({id:nid++,t,x:gpos.x,y:gpos.y,w:P[t].w,h:P[t].h,o:defO(t,gpos.x,gpos.y)});sync();showGhost(t,p)}
function del(){
 if(MAKE&&!selW)return; // host: an author changes only the wiring
 if(selW){push();wires=wires.filter(w=>w.id!==selW);selW=null;sync();return}
 const i=byId(sel);if(!i)return;push();
 const gone=new Set(items.filter(o=>o.id===i.id||V.rail.get(o.id)===i.id||(kind(i.t)==='rail'&&kind(o.t)==='jmp'&&jOnRail(o,i))).map(o=>o.id));
 items=items.filter(o=>!gone.has(o.id));wires=wires.filter(w=>!gone.has(+w.a.split('.')[0])&&!gone.has(+w.b.split('.')[0]));sel=null;sync();
}
function doUndo(){if(!undo.length)return;const u=JSON.parse(undo.pop());items=u.items;wires=u.wires;sel=null;selW=null;sync()}

world.addEventListener('pointerdown',e=>{
 if(e.button>0)return;const p=pt(e);lastP=p;
 if(mode==='wire'){
  e.preventDefault();
  const pe=e.target.closest('.pt');
  if(pe){const k=pe.dataset.k;
   if(wStart&&wStart!==k){if(addWire(wStart,k)){wStart=null;drawWires(true);status()}moveRub(p);return}
   if(used(k)&&!wStart){status(busyMsg(k));return}
   wStart=k;wDrag=true;selW=null;drawWires(true);status();moveRub(p);return}
  const we=e.target.closest('.w'),el=e.target.closest('.it');wStart=null;rub.style.display='none';
  selW=we?+we.dataset.w:null;sel=!we&&el&&el!==ghost?+el.dataset.id:null;sync();return;
 }
 if(mode==='op'){
  const el=e.target.closest('.it'),it=el&&byId(+el.dataset.id);
  if(it&&P[it.t].op){e.preventDefault();if(P[it.t].op==='m'){SIM.press[it.id]=1;opHeld=it.id}else SIM.press[it.id]=SIM.press[it.id]?0:1;R=solve(SIM);paint()}
  else{sel=it?it.id:null;sync()}
  return;
 }
 if(tool){armed=true;showGhost(tool,p);e.preventDefault();return}
 const el=e.target.closest('.it');
 if(!el||el===ghost){sel=null;sync();return}
 const it=byId(+el.dataset.id);if(!it)return;
 sel=it.id;
 drag={it,ox:p.x-(it.x+it.w/2),oy:p.y-(it.y+it.h/2),snap:JSON.stringify({items,wires}),moved:false,
  car:it.t==='cpu'?plugged(it).map(o=>({o,dx:o.x-it.x,dy:o.y-it.y})):kind(it.t)==='rail'?items.filter(o=>V.rail.get(o.id)===it.id||(kind(o.t)==='jmp'&&jOnRail(o,it))).map(o=>({o,dx:o.x-it.x,dy:o.y-it.y})):it.t==='tank'?items.filter(o=>o.t==='lvl'&&tankOf(o)===it).map(o=>({o,dx:o.x-it.x,dy:o.y-it.y})):[]};
 try{world.setPointerCapture(e.pointerId)}catch(_){}
 e.preventDefault();sync();
});
function moveRub(p){if(!wStart){rub.style.display='none';return}const a=portXY(wStart);if(!a)return;rub.setAttribute('x1',a.x);rub.setAttribute('y1',a.y);rub.setAttribute('x2',p.x);rub.setAttribute('y2',p.y);rub.style.display='block'}
on(window,'pointermove',e=>{
 const p=pt(e);lastP=p;
 if(mode==='wire'){moveRub(p);const pe=e.target.closest&&e.target.closest('.pt');if(pe&&!wStart)status('Screw: <b>'+pname(pe.dataset.k)+'</b>');return}
 if(drag){
  const{it,car}=drag,r=snap(it.t,p.x-drag.ox,p.y-drag.oy,it.id,true,car.map(c=>c.o.id),it.t==='cpu'?car.reduce((a,c)=>a+c.o.w,it.w):it.w);
  if(car.length){const Z=kind(it.t)==='fld'?MA:PL,lo=Math.max(Z.y,...car.map(c=>Z.y-c.dy)),hi=Math.min(Z.y+Z.h-it.h,...car.map(c=>Z.y+Z.h-c.dy-c.o.h));r.y=clamp(r.y,lo,hi)}
  if(r.x!==it.x||r.y!==it.y){it.x=r.x;it.y=r.y;car.forEach(c=>{c.o.x=it.x+c.dx;c.o.y=it.y+c.dy});drag.moved=true;sync()}
  return;
 }
 showGhost(barDrag||tool,p);
});
on(window,'pointerup',e=>{
 const p=pt(e);
 if(opHeld){SIM.press[opHeld]=0;opHeld=null;R=solve(SIM);paint();return}
 if(mode==='wire'){if(wDrag&&wStart){const el=document.elementFromPoint(e.clientX,e.clientY),pe=el&&el.closest&&el.closest('.pt');if(pe&&pe.dataset.k!==wStart&&addWire(wStart,pe.dataset.k)){wStart=null;rub.style.display='none';drawWires(true);status()}}wDrag=false;return}
 if(drag){if(drag.moved){undo.push(drag.snap);if(undo.length>80)undo.shift()}drag=null;sync();return}
 if(barDrag){const t=barDrag;barDrag=null;if(p.zone&&(kind(t)==='fld')===(p.zone==='m')){setTool(t);place(t,p)}else showGhost(tool,p);return}
 if(armed&&tool){armed=false;place(tool,p)}
});
on(window,'pointercancel',()=>{barDrag=null;armed=false;wDrag=false;if(opHeld){SIM.press[opHeld]=0;opHeld=null}if(drag){drag=null;sync()}});
world.addEventListener('contextmenu',e=>{e.preventDefault();if(tool)setTool(null);else if(wStart){wStart=null;rub.style.display='none';drawWires(true);status()}else{sel=null;selW=null;sync()}});

const bar=$('bar');
if(!VIEW)bar.innerHTML=GR.map((g,gi)=>`<div class="grp"><h3>${g}</h3>`+Object.entries(P).filter(([,d])=>d.g===gi).map(([t,d])=>`<button class="tool" type="button" id="tool-${t}" data-t="${t}" aria-pressed="false"><span class="ico${d.k==='fld'?' f':''}">${svg(t,d.iw||d.w,d.ih||d.h,4,'xMidYMid meet')}</span><span><b>${d.n}</b></span></button>`).join('')+'</div>').join('');
bar.addEventListener('pointerdown',e=>{const b=e.target.closest('.tool');if(b&&e.button===0)barDrag=b.dataset.t});
bar.addEventListener('click',e=>{const b=e.target.closest('.tool');if(b)setTool(tool===b.dataset.t?null:b.dataset.t)});
$('wcols').innerHTML=WC.map(([n,c],i)=>`<button type="button" class="sw" id="wc-${i}" data-c="${i}" aria-pressed="${i===0}"><i style="background:${i===0?'conic-gradient(#d8262b 0 25%,#1f5fd1 0 50%,#5a3420 0 75%,#17a046 0)':i===5?'repeating-linear-gradient(45deg,#17a046 0 4px,#ffd200 0 8px)':c}"></i>${n}</button>`).join('');
$('wcols').addEventListener('click',e=>{const b=e.target.closest('.sw');if(!b)return;wcol=+b.dataset.c;root.querySelectorAll('.sw').forEach(x=>x.setAttribute('aria-pressed',x===b));
 if(selW){const w=wires.find(w=>w.id===selW);if(w&&wcol){push();w.c=wcol;sync()}}});
root.querySelector('.seg')?.addEventListener('click',e=>{const b=e.target.closest('button');if(b)setMode(b.dataset.m)});

on(window,'keydown',e=>{
 if(VIEW)return; // host: every shortcut edits
 if(e.target.matches('input,select,textarea'))return;
 if(e.key==='Escape'){if(wStart){wStart=null;rub.style.display='none';drawWires(true);status();return}setTool(null);sel=null;selW=null;sync()}
 else if((e.key==='Delete'||e.key==='Backspace')&&(sel||selW)){e.preventDefault();del()}
 else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();doUndo()}
 else if(sel&&mode==='build'&&e.key.startsWith('Arrow')){
  const i=byId(sel);if(!i)return;e.preventDefault();push();
  const st=kind(i.t)==='dev'?G:10,dx={ArrowLeft:-st,ArrowRight:st}[e.key]||0,dy={ArrowUp:-st,ArrowDown:st}[e.key]||0,Z=kind(i.t)==='fld'?MA:PL;
  const all=[i,...(kind(i.t)==='rail'?items.filter(o=>V.rail.get(o.id)===i.id):[])];
  if(all.every(o=>o.x+dx>=Z.x&&o.x+o.w+dx<=Z.x+Z.w&&o.y+dy>=Z.y&&o.y+o.h+dy<=Z.y+Z.h))all.forEach(o=>{o.x+=dx;o.y+=dy});
  sync();
 }
});
$('undo').onclick=doUndo;
if(DBG)$('fault').onclick=useFault;
$('del').onclick=del;
$('clear').onclick=()=>{if(!items.length&&!wires.length)return;push();items=[];wires=[];sel=null;selW=null;sync()};
drawMissionOptions();
$('mission').onchange=e=>{save();setTool(null);load(e.target.value);host.missionChanged(S.mid)};
$('verdict').addEventListener('click',e=>{const b=e.target.closest('[data-next]');if(b){save();load(b.dataset.next);host.missionChanged(S.mid)}});
$('props').addEventListener('input',e=>{const i=byId(sel);if(!i||!i.o)return;const id=e.target.id,v=+e.target.value;if(id==='pr-lv')i.o.lv=v;else if(id==='pr-out')i.o.out=v;else if(id==='pr-rt')i.o.rt=v;else return;R=solve(SIM);paint()});
$('props').addEventListener('change',e=>{const i=byId(sel);if(!i||!i.o)return;const id=e.target.id;if(id==='pr-ea'||id==='pr-eb'){const[v,at]=e.target.value.split(':');i.o[id==='pr-ea'?'a':'b']=v?{tk:+v,at}:null}if(id==='pr-inv')i.o.inv=e.target.value==='1';sync()});
$('props').addEventListener('click',e=>{const b=e.target.closest('[data-md]'),i=byId(sel);if(b&&i&&i.o){i.o.md=b.dataset.md;sync()}});
$('restart').onclick=()=>{dropTool();delete S.saves[S.mid];host.reset(S.mid);load(S.mid)};
$('wchk').addEventListener('click',e=>{const b=e.target.closest('button');if(!b||!b.dataset.id)return;sel=+b.dataset.id;selW=null;sync();const el=els.get(sel);if(el)el.scrollIntoView({block:'center',behavior:'smooth'})});
$('runbtn').onclick=()=>{SIM.run=!SIM.run;SIM.q={};R=solve(SIM);paint();panel();save()};
$('dl').onclick=()=>{loadProg();R=solve(SIM);paint();panel();save()};
$('prog').addEventListener('input',()=>{const e=$('perr');e.classList.remove('e');e.textContent='Edited. Load to PLC to apply.';save()});

const stage=$('stage');
let raf=0;const ro=new ResizeObserver(()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(()=>{scale=stage.clientWidth/WW;world.style.transform=`scale(${scale})`;stage.style.height=WH*scale+"px"})});
ro.observe(stage);
let tk=0;const timer=setInterval(()=>{if(!items.length)return;R=step(SIM,100);flow(100);paint();if(++tk%300===0&&!drag)save()},100); // host: background save every 30 s


/* ---------- host: catalog, progress and lifecycle ---------- */
function reportPass(M,win,stars){const vs=M.id+'|'+win;if(vs!==verSig){verSig=vs;host.verdict?.(M.id,win)}const sg=win&&!M.ex&&!drag?M.id+'|'+stars:'';if(sg&&sg!==passSig)host.passed(M.id,stars);passSig=sg}
function drawMissionOptions(){const sl=$('mission'),cur=sl.value;sl.innerHTML=MIS.map(m=>`<option value="${m.id}">${m.name}${PRG[m.id]?' · '+'★'.repeat(PRG[m.id].stars)+'☆'.repeat(3-PRG[m.id].stars):''}</option>`).join('');if(cur)sl.value=cur}
drawMissionOptions();
{const sv=host.initial.saves||{};S={mid:MIS.some(m=>m.id===host.initial.mid)?host.initial.mid:'m1',saves:{...sv}};load(S.mid);if(VIEW||DBG)setMode(MAKE?'wire':'op')}
return{
 destroy(){clearInterval(timer);cancelAnimationFrame(raf);ro.disconnect();offs.forEach(f=>f())},
 snapshot(){save();return{mid:S.mid,data:S.saves[S.mid]}},
 mid(){return S.mid},
 setSave(mid,data){if(data)S.saves[mid]=data;else delete S.saves[mid];if(S.mid===mid){verSig='';dropTool();load(mid)}},
 setProgress(p){PRG=p||{};drawMissionOptions()}
};
}
