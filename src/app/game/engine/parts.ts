// @ts-nocheck -- ported verbatim from the original single-file game.
/**
 * Part geometry: size, kind (rail, duct, dev, jmp, fld), terminals
 * [key, x, y, label], internal links (L) and drawing. Names, prices and the
 * help text (INFO) are overwritten from the backend catalog at start-up.
 */
import { D } from './drawing';

const GR=['Mounting','Power','Control','Switching','Wiring','Field inputs','Field outputs'];
const DP=(w,h)=>['a','b','c','d','e','f'].map((n,i)=>[n,6+(i%3)*10,i<3?12.5:h-12.5,'point '+(i+1)]),DL=['b','c','d','e','f'].map(n=>['a',n]);
const ch8=(w,h)=>[...Array(8)].map((_,i)=>['c'+i,9+(i%4)*10,i<4?13:h-13,'channel .'+i]);
const P={
 railL:{n:'DIN rail, long',g:0,k:'rail',w:640,h:26,c:12,iw:120,d:D.rail},
 railS:{n:'DIN rail, short',g:0,k:'rail',w:320,h:26,c:7,iw:80,d:D.rail},
 ductH:{n:'Wire duct, horizontal',g:0,k:'duct',w:640,h:44,c:18,iw:120,d:D.duct},
 ductV:{n:'Wire duct, vertical',g:0,k:'duct',w:44,h:320,c:10,ih:120,d:D.duct},
 feed:{n:'Mains feed 400 V',g:1,k:'dev',w:60,h:84,c:20,d:D.feed,p:(w,h)=>['L1','L2','L3','N','PE'].map((n,i)=>[n,6.5+i*12,h-12.5,n])},
 main:{n:'Main breaker 3P',g:1,k:'dev',w:78,h:118,c:90,d:(w,h)=>D.brk(w,h,3,'C32 · 0–I'),p:(w,h)=>[['1',13,12,'1 (L1 in)'],['3',39,12,'3 (L2 in)'],['5',65,12,'5 (L3 in)'],['2',13,h-12,'2 (L1 out)'],['4',39,h-12,'4 (L2 out)'],['6',65,h-12,'6 (L3 out)']],L:[['1','2'],['3','4'],['5','6']]},
 mcb:{n:'Circuit breaker 1P',g:1,k:'dev',w:26,h:118,c:25,d:(w,h)=>D.brk(w,h,1,'C16'),p:(w,h)=>[['1',13,12,'1 (in)'],['2',13,h-12,'2 (out)']],L:[['1','2']]},
 psu:{n:'Power supply 24 V',g:1,k:'dev',w:90,h:150,c:140,d:D.psu,p:(w,h)=>[['L',14,11,'L (phase in)'],['N',34.7,11,'N (neutral in)'],['PE',55.4,11,'PE'],['p1',14,h-11,'+ 24 V'],['p2',34.7,h-11,'+ 24 V'],['m1',55.4,h-11,'− 0 V'],['m2',76.1,h-11,'− 0 V']],L:[['p1','p2'],['m1','m2']]},
 fuse:{n:'Fuse terminal',g:1,k:'dev',w:12,h:96,c:6,d:D.fuse,p:(w,h)=>[['t',6.5,11,'top'],['b',6.5,h-11,'bottom']],L:[['t','b']]},
 cpu:{n:'PLC CPU',g:2,k:'dev',w:120,h:160,c:480,d:(w,h,s)=>D.plc(w,h,'cpu',s),p:()=>[['L+',9,13,'L+ (24 V supply)'],['M',19,13,'M (0 V)']]},
 di:{n:'Digital input module',g:2,k:'dev',w:46,h:160,c:160,d:(w,h,s)=>D.plc(w,h,'di',s),p:ch8},
 dq:{n:'Digital output module',g:2,k:'dev',w:46,h:160,c:160,d:(w,h,s)=>D.plc(w,h,'dq',s),p:ch8},
 ai:{n:'Analog input module',g:2,k:'dev',w:46,h:160,c:260,d:(w,h)=>D.plc(w,h,'ai'),p:()=>[0,1,2,3].map(i=>['c'+i,9+i*10,13,'analog channel '+i])},
 sw:{n:'Ethernet switch',g:2,k:'dev',w:60,h:130,c:120,d:(w,h)=>D.plc(w,h,'sw')},
 cont:{n:'Contactor',g:3,k:'dev',tg:'K',w:64,h:110,c:55,d:D.con,p:(w,h)=>[['1',13,11,'1 (L1)'],['3',32,11,'3 (L2)'],['5',51,11,'5 (L3)'],['2',13,h-11,'2 (T1)'],['4',32,h-11,'4 (T2)'],['6',51,h-11,'6 (T3)'],['A1',12,30,'A1 (coil +)'],['A2',52,30,'A2 (coil −)'],['13',12,h-30,'13 (aux NO)'],['14',52,h-30,'14 (aux NO)']]},
 rel:{n:'Interface relay',g:3,k:'dev',tg:'K',w:22,h:100,c:15,d:D.rel,p:(w,h)=>[['A1',6,9,'A1 (coil +)'],['14',16,9,'14 (NO contact)'],['A2',6,h-9,'A2 (coil −)'],['11',16,h-9,'11 (common)']]},
 term:{n:'Terminal',g:4,k:'dev',w:10,h:84,c:2,d:(w,h)=>D.ter(w,h,0),p:(w,h)=>[['t',5.5,12.5,'top'],['b',5.5,h-12.5,'bottom']],L:[['t','b']]},
 pe:{n:'PE terminal',g:4,k:'dev',w:10,h:84,c:4,d:(w,h)=>D.ter(w,h,1),p:(w,h)=>[['t',5.5,12.5,'top'],['b',5.5,h-12.5,'bottom']],L:[['t','b']]},
 distR:{n:'Distribution block +24 V',g:4,k:'dev',w:32,h:84,c:8,wc:1,d:(w,h)=>D.dist(w,h,'#d8262b','+24'),p:DP,L:DL},
 distB:{n:'Distribution block 0 V',g:4,k:'dev',w:32,h:84,c:8,wc:2,d:(w,h)=>D.dist(w,h,'#1f5fd1','0 V'),p:DP,L:DL},
 distG:{n:'Distribution block, phase',g:4,k:'dev',w:32,h:84,c:10,wc:3,d:(w,h)=>D.dist(w,h,'#5c636a','L'),p:DP,L:DL},
 distPE:{n:'Distribution block PE',g:4,k:'dev',w:32,h:84,c:8,wc:5,d:(w,h)=>D.dist(w,h,'pe','PE'),p:DP,L:DL},
 stop:{n:'End stop',g:4,k:'dev',w:10,h:52,c:3,d:D.stop},
 jmp2:{n:'Jumper bar, 2-pole',g:4,k:'jmp',w:20,h:10,c:2,iw:30,d:D.jmp},
 jmp3:{n:'Jumper bar, 3-pole',g:4,k:'jmp',w:30,h:10,c:3,iw:30,d:D.jmp},
 jmp5:{n:'Jumper bar, 5-pole',g:4,k:'jmp',w:50,h:10,c:4,iw:50,d:D.jmp},
 jmp10:{n:'Jumper bar, 10-pole',g:4,k:'jmp',w:100,h:10,c:6,iw:100,d:D.jmp},
 pb:{n:'Start button (NO)',g:5,k:'fld',w:44,h:60,c:18,tg:'S',op:'m',d:(w,h,s)=>D.pb(w,h,s,'#2fb14f','#1b6b30','START'),p:(w,h)=>[['13',12,h-6,'13 (NO)'],['14',32,h-6,'14 (NO)']]},
 pbs:{n:'Stop button (NC)',g:5,k:'fld',w:44,h:60,c:18,tg:'S',op:'m',d:(w,h,s)=>D.pb(w,h,s,'#d7261e','#7d1610','STOP'),p:(w,h)=>[['11',12,h-6,'11 (NC)'],['12',32,h-6,'12 (NC)']]},
 estop:{n:'Emergency stop (NC)',g:5,k:'fld',w:52,h:64,c:45,tg:'S',op:'t',d:D.estop,p:(w,h)=>[['11',14,h-6,'11 (NC)'],['12',38,h-6,'12 (NC)']]},
 sel:{n:'Selector switch',g:5,k:'fld',w:44,h:60,c:22,tg:'S',op:'t',d:D.sel,p:(w,h)=>[['13',12,h-6,'13 (NO)'],['14',32,h-6,'14 (NO)']]},
 limit:{n:'Limit switch',g:5,k:'fld',w:40,h:64,c:30,tg:'B',op:'t',d:D.limit,p:(w,h)=>[['13',12,h-5,'13 (NO)'],['14',28,h-5,'14 (NO)']]},
 prox:{n:'Inductive sensor',g:5,k:'fld',w:28,h:72,c:40,tg:'B',op:'t',d:D.prox,p:(w,h)=>[['BN',6,h-4,'BN (+24 V)'],['BU',14,h-4,'BU (0 V)'],['BK',22,h-4,'BK (output)']]},
 photo:{n:'Photo sensor',g:5,k:'fld',w:48,h:52,c:60,tg:'B',op:'t',d:D.photo,p:(w,h)=>[['BN',12,h-5,'BN (+24 V)'],['BU',24,h-5,'BU (0 V)'],['BK',36,h-5,'BK (output)']]},
 lvl:{n:'Level switch',g:5,k:'fld',w:34,h:48,c:55,tg:'B',d:D.lvl,p:(w,h)=>[['BN',12,h-4,'BN (+24 V)'],['BU',21,h-4,'BU (0 V)'],['BK',30,h-4,'BK (output)']]},
 lampG:{n:'Signal lamp, green',g:6,k:'fld',w:36,h:64,c:20,tg:'H',d:(w,h,s)=>D.lamp(w,h,s,'#5dff8a','#2f6b44'),p:(w,h)=>[['X1',10,h-5,'X1 (+)'],['X2',26,h-5,'X2 (−)']]},
 lampR:{n:'Signal lamp, red',g:6,k:'fld',w:36,h:64,c:20,tg:'H',d:(w,h,s)=>D.lamp(w,h,s,'#ff6a5a','#6b2a26'),p:(w,h)=>[['X1',10,h-5,'X1 (+)'],['X2',26,h-5,'X2 (−)']]},
 valve:{n:'Solenoid valve 24 V',g:6,k:'fld',w:60,h:64,c:70,tg:'Y',d:D.valve,p:(w,h)=>[['A1',22,h-5,'A1 (+)'],['A2',38,h-5,'A2 (−)']]},
 motor:{n:'Motor 3~',g:6,k:'fld',w:100,h:70,c:300,tg:'M',d:D.motor,iw:100,p:()=>['U','V','W','PE'].map((n,i)=>[n,36+i*10,11,n])},
 conv:{n:'Conveyor with drive',g:6,k:'fld',w:340,h:90,c:600,tg:'M',d:D.conv,p:(w,h)=>['U','V','W','PE'].map((n,i)=>[n,20+i*10,h-5,n])},
 pump:{n:'Pump 3~',g:6,k:'fld',w:120,h:76,c:450,tg:'M',d:D.pump,pp:[[0,50],[120,8]],p:(w,h)=>['U','V','W','PE'].map((n,i)=>[n,62+i*10,h-5,n])},
 tank:{n:'Tank with level',g:6,k:'fld',w:120,h:170,c:150,tg:'T',d:D.tank}
};
/* what each part is for, and how it is wired */
const INFO={
 railL:['Standard 35 mm top-hat rail. Every modular device in the cabinet clips onto it.','No wiring. Screw it to the plate and leave room for a wire duct above it.'],
 railS:['Short 35 mm top-hat rail for a small group of devices.','No wiring. Screw it to the plate and leave room for a wire duct above it.'],
 ductH:['Slotted channel that carries wires between devices and keeps the cabinet tidy.','No wiring. Put one just above each rail; wires route through the nearest duct automatically.'],
 ductV:['Vertical duct that links the horizontal ducts, usually at the side of the plate.','No wiring. Wires that change rows run down it.'],
 feed:['Incoming supply terminals where the building cable lands: 400 V three-phase L1, L2, L3, neutral N and protective earth PE.','L1, L2, L3 to the main breaker inputs 1, 3, 5. N to the power supply N. PE to the power supply PE and to every motor PE.'],
 main:['Main breaker: switches off and protects the whole cabinet against overload and short circuit.','Inputs 1, 3, 5 from feed L1, L2, L3. Outputs 2, 4, 6 feed the contactors; output 2 also feeds the 24 V power supply L.'],
 mcb:['Small breaker that protects one circuit, such as the power supply.','In (1) from a phase, out (2) to the load, for example the power supply L.'],
 psu:['Turns 230 V AC into 24 V DC for the PLC, buttons, sensors, relays, coils and lamps.','L from a phase (main breaker 2), N from feed N, PE from feed PE. + (24 V) to CPU L+, button contacts and sensor BN. − (0 V) to CPU M, sensor BU and the return side (A2, X2) of every coil and lamp.'],
 fuse:['Terminal with a fuse inside that protects a single sensor or valve circuit.','Top from +24 V, bottom to the device it protects.'],
 cpu:['The brain of the machine: every scan it reads the inputs, runs your program and sets the outputs.','L+ to +24 V and M to 0 V. Plug input and output modules in directly to its right on the same rail; they get addresses in that order.'],
 di:['Eight 24 V digital inputs. A channel reads 1 when it sees +24 V.','Each channel to a button or switch contact, or a sensor output BK. The other side of the contact goes to +24 V. Must sit directly right of the CPU or of another module.'],
 dq:['Eight 24 V digital outputs. A channel gives +24 V while its Q bit is 1.','Each channel to the + side of one load: coil A1, lamp X1 or valve A1. The other side of the load goes to 0 V.'],
 ai:['Four analog inputs for 0–10 V or 4–20 mA signals. Not simulated in this game.','Analog sensor signal to a channel; sensor supply from 24 V.'],
 sw:['Industrial Ethernet switch linking the PLC, an HMI panel and drives.','Network cables only (not simulated). Mount it on a rail.'],
 cont:['Contactor: a heavy relay whose 24 V coil switches the three motor phases.','Coil: A1 from a DQ output, A2 to 0 V. Power: 1, 3, 5 from main breaker 2, 4, 6; 2, 4, 6 to motor U, V, W. Aux 13–14 closes with the coil.'],
 rel:['Interface relay: separates a PLC output from the circuit it switches.','Coil: A1 from a DQ output, A2 to 0 V. Contact: 11 is common, 14 closes while the coil is on.'],
 jmp2:['Plug-in jumper bar that bridges 2 terminals side by side through their centre slot, so one wire into any of them reaches all 2.','Drop it on a row of terminals; it snaps to the terminal under its left end. Feed one terminal of the group with a wire and take one wire on from each of the others. It must sit fully on terminals.'],
 jmp3:['Plug-in jumper bar that bridges 3 terminals side by side through their centre slot, so one wire into any of them reaches all 3.','Drop it on a row of terminals; it snaps to the terminal under its left end. Feed one terminal of the group with a wire and take one wire on from each of the others. It must sit fully on terminals.'],
 jmp5:['Plug-in jumper bar that bridges 5 terminals side by side through their centre slot, so one wire into any of them reaches all 5.','Drop it on a row of terminals; it snaps to the terminal under its left end. Feed one terminal of the group with a wire and take one wire on from each of the others. It must sit fully on terminals.'],
 jmp10:['Plug-in jumper bar that bridges 10 terminals side by side through their centre slot, so one wire into any of them reaches all 10.','Drop it on a row of terminals; it snaps to the terminal under its left end. Feed one terminal of the group with a wire and take one wire on from each of the others. It must sit fully on terminals.'],
 term:['Feed-through terminal: the tidy hand-over point between cabinet wiring and field cables. With a jumper bar, a row of terminals shares one potential.','Top and bottom are joined inside: cabinet wire on one side, field cable on the other. Close each row with end stops.'],
 pe:['Protective-earth terminal, bonded to the rail.','Green-yellow PE wires only: from feed PE to motors and metal parts.'],
 distR:['Distribution block for +24 V. Every screw takes one wire, so this is how one potential reaches several devices: all six points are joined inside.','One wire in from the power supply +, then one wire from each free point to a CPU L+, button contact or sensor BN.'],
 distB:['Distribution block for 0 V: six points joined inside, so 0 V can reach many devices with one wire per screw.','One wire in from the power supply −, then one wire from each free point to CPU M, sensor BU, coil A2 or lamp X2.'],
 distG:['Distribution block for one phase or any shared point: six points joined inside.','One wire in (for example from main breaker 2), then one wire per point out (power supply L, contactor 1). Also used to join two contactor outputs to one motor terminal.'],
 distPE:['Protective-earth distribution block: six PE points joined inside.','One wire in from feed PE, then one green-yellow wire to the power supply PE and to each motor PE.'],
 stop:['End clamp that stops terminals sliding along the rail.','No wiring. One at each end of a terminal row.'],
 pb:['Momentary push button with a normally open contact: closed only while held.','13 to +24 V, 14 to a DI channel. The input reads 1 while pressed.'],
 pbs:['Push button with a normally closed contact: opens while pressed. A broken wire also stops the machine, so it fails safe.','11 to +24 V, 12 to a DI channel. The input reads 1 normally and 0 when pressed, so use AND I… in the program.'],
 estop:['Emergency stop: a latching NC mushroom button. Once hit it stays pressed until it is pulled out (click again in Operate).','11 to +24 V, 12 to a DI channel. Normally 1, 0 when hit. The program must not restart by itself after reset.'],
 sel:['Two-position selector switch, for modes such as Auto and Manual.','13 to +24 V, 14 to a DI channel. Reads 1 in position I.'],
 limit:['Limit switch with a roller lever: closes when a moving part reaches the end of its travel.','13 to +24 V, 14 to a DI channel.'],
 prox:['Inductive proximity sensor (PNP, 3-wire): detects metal near its orange face without touching it.','BN (brown) to +24 V, BU (blue) to 0 V, BK (black) output to a DI channel.'],
 photo:['Photoelectric sensor: its output switches on when an object blocks the light beam.','BN (brown) to +24 V, BU (blue) to 0 V, BK (black) output to a DI channel.'],
 lampG:['Green 24 V signal lamp, usually meaning running.','X1 from a DQ output, X2 to 0 V.'],
 lampR:['Red 24 V signal lamp, usually meaning fault, stopped or full.','X1 from a DQ output, X2 to 0 V.'],
 valve:['Solenoid valve with two pipe ends, A (left) and B (right). An end piped to the bottom of a tank empties that tank; an end piped to the top fills it. Bottom of one tank to top of another moves liquid between them while the 24 V coil is on.','A1 from a DQ output, A2 to 0 V. In its settings choose what each end is piped to and the flow rate. An end left on nothing is an open supply (into a top) or a drain to waste (from a bottom).'],
 lvl:['Level switch (3-wire PNP) in the tank wall: its output switches when the liquid reaches the probe. The height where it sits on the wall is the switch point.','Drag it onto the right-hand wall of a tank. BN to +24 V, BU to 0 V, BK to a DI channel. In its settings choose high level (on at or above the point) or low level (on below it).'],
 motor:['Three-phase induction motor (400 V). It turns when it gets three different phases; swapping two of them reverses it.','U, V, W from contactor outputs 2, 4, 6 (never straight from the breaker), PE to protective earth.'],
 conv:['Belt conveyor driven by a three-phase gear motor.','U, V, W from contactor outputs 2, 4, 6, PE to protective earth.'],
 pump:['Centrifugal pump on a three-phase motor. While the motor runs it sucks through end A (left) and pushes out of end B (top right), so unlike a valve it can lift liquid into a fuller or higher tank.','U, V, W from contactor outputs 2, 4, 6, PE to protective earth. In its settings pipe the suction to a tank bottom (or a well) and the discharge to a tank top (or the drain), and set the flow. Guard it with a level switch so it never runs dry.'],
 tank:['Process tank with a simulated liquid level. Valve ends piped to its bottom empty it, ends piped to its top fill it, and level switches on its wall report the level.','No wiring. In its settings set the level and an optional constant outflow for consumers. Pipe valves to it from the valve settings, and drag level switches onto its right-hand wall.']
};
for(const t in P)P[t].ports=P[t].p?P[t].p(P[t].w,P[t].h):[];
const svg=(t,w,h,pad=0,ar='none',s)=>`<svg viewBox="${-pad} ${-pad} ${w+pad*2} ${h+pad*2}" preserveAspectRatio="${ar}" aria-hidden="true">${P[t].d(w,h,s)}</svg>`;
const WC=[['Auto',''],['+24 V','#d8262b'],['0 V','#1f5fd1'],['Phase','#5a3420'],['N','#4aa8ee'],['PE','#17a046'],['Signal','#8a4fd8']];

export { GR, P, INFO, svg, WC };
