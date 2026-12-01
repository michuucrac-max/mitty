import fs from "node:fs";
import path from "node:path";
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, StringSelectMenuBuilder, SlashCommandBuilder, PermissionFlagsBits, ChannelSelectMenuBuilder, ChannelType } from "discord.js";

const STATE_PATH=path.resolve("./economy-state.json");
const ITEMS_PATH=path.resolve("./economy-items.json");
const CONFIG_PATH=path.resolve("./economy-config.json");
const sessions=new Map();
const defaults={guilds:{}};
const defaultConfig={market:{enabled:true,chancePerCheck:0.002,durationMs:300000},cooldowns:{work:900000,mine:600000,fish:600000,crime:1800000}};
const defaultItems={
 rusty_pickaxe:{name:"Pico gastado",emoji:"⛏️",price:180,sell:45,rarity:"Común",description:"Necesario para minar."},
 willow_rod:{name:"Caña de sauce",emoji:"🎣",price:220,sell:55,rarity:"Común",description:"Necesaria para pescar."},
 canvas_bag:{name:"Bolsa de explorador",emoji:"🎒",price:140,sell:35,rarity:"Común",description:"Necesaria para recolectar."},
 lucky_charm:{name:"Amuleto de la suerte",emoji:"🍀",price:650,sell:180,rarity:"Raro",description:"Un talismán curioso."},
 moonstone:{name:"Piedra lunar",emoji:"🌙",price:0,sell:420,rarity:"Raro",description:"Una piedra luminosa."},
 copper_ore:{name:"Mineral de cobre",emoji:"🟠",price:0,sell:65,rarity:"Común",description:"Mineral recién extraído."},
 silver_ore:{name:"Mineral de plata",emoji:"🥈",price:0,sell:155,rarity:"Poco común",description:"Una veta de plata."},
 river_fish:{name:"Pez de río",emoji:"🐟",price:0,sell:75,rarity:"Común",description:"Una captura fresca."},
 golden_koi:{name:"Koi dorado",emoji:"🐠",price:0,sell:360,rarity:"Épico",description:"Una captura extraordinaria."},
 forest_herb:{name:"Hierba luminosa",emoji:"🌿",price:0,sell:90,rarity:"Poco común",description:"Crece en rincones apartados."},
 iron_ingot:{name:"Lingote de hierro",emoji:"🔩",price:0,sell:125,rarity:"Poco común",description:"Un lingote trabajado."},
 sealed_letter:{name:"Carta sellada",emoji:"✉️",price:0,sell:210,rarity:"Raro",description:"Una carta misteriosa."},
 starlight_relic:{name:"Reliquia estelar",emoji:"✨",price:0,sell:900,rarity:"Legendario",description:"Recompensa única de Molly."},
 cracked_crown:{name:"Corona agrietada",emoji:"👑",price:0,sell:1250,rarity:"Legendario",description:"Un hallazgo extraordinario."},
 mystery_crate:{name:"Caja del bazar",emoji:"📦",price:480,sell:120,rarity:"Especial",description:"Una caja de contenido inesperado."}
};
function read(file,fallback){try{return {...fallback,...JSON.parse(fs.readFileSync(file,"utf8"))};}catch{return structuredClone(fallback);}}
let state=read(STATE_PATH,defaults),config=read(CONFIG_PATH,defaultConfig),items=read(ITEMS_PATH,defaultItems);
function save(){const tmp=STATE_PATH+".tmp";fs.writeFileSync(tmp,JSON.stringify(state,null,2));fs.renameSync(tmp,STATE_PATH);}
function saveConfig(){const tmp=CONFIG_PATH+".tmp";fs.writeFileSync(tmp,JSON.stringify(config,null,2));fs.renameSync(tmp,CONFIG_PATH);}
function guild(g){state.guilds[g]||={users:{},marketChannelId:null,market:null,lastMarketCheck:0};return state.guilds[g];}
function user(g,u){const d=guild(g);d.users[u]||={coins:350,inventory:{},cooldowns:{},dailyAt:0,stats:{jobs:0,mined:0,fished:0,gathered:0,crimes:0,sold:0,dailyClaims:0}};const x=d.users[u];x.coins=Number.isFinite(Number(x.coins))?Number(x.coins):350;x.inventory||={};x.cooldowns||={};x.dailyAt=Number(x.dailyAt)||0;x.stats||={};x.stats.jobs??=0;x.stats.mined??=0;x.stats.fished??=0;x.stats.gathered??=0;x.stats.crimes??=0;x.stats.sold??=0;x.stats.dailyClaims??=0;return x;}
const fmt=n=>Number(n).toLocaleString("es-CO");
const conditionName=c=>c==="blessed"?" ✨ Bendito":c==="cursed"?" ☠️ Maldito":"";
const price=(n,c)=>Math.round(n*(c==="blessed"?1.35:c==="cursed"?0.65:1));
function count(u,id){return (u.inventory[id]||[]).reduce((a,s)=>a+s.amount,0);}
function merchantComment(id,condition){if(condition==="blessed")return "«¡Qué pieza tan bonita! Tiene un brillo especial. Me la quedo»";const lines={river_fish:"«¡Fresquito! Justo lo que buscaba para el puesto»",golden_koi:"«¡Un koi dorado! Esto no se ve todos los días»",copper_ore:"«Buen mineral. Puedo trabajar con esto»",silver_ore:"«La plata está bastante limpia. Trato hecho»",forest_herb:"«Estas hierbas son difíciles de encontrar. Me interesan»",iron_ingot:"«Un lingote bien trabajado. Acepto»",sealed_letter:"«No haré preguntas sobre esta carta... trato hecho»",honey_bread:"«Huele delicioso. Me llevo uno»",blue_flower:"«Qué color tan bonito. Va directo al escaparate»",parcel:"«El paquete llegó intacto. Buen trabajo»"};return lines[id]||"«No está mal. Creo que podemos llegar a un acuerdo»";}
function add(u,id,c="normal"){u.inventory[id]||=[];const s=u.inventory[id].find(x=>x.condition===c);if(s)s.amount++;else u.inventory[id].push({amount:1,condition:c});}
function take(u,id,c){const a=u.inventory[id]||[],s=a.find(x=>x.condition===c&&x.amount>0);if(!s)return false;s.amount--;u.inventory[id]=a.filter(x=>x.amount>0);if(!u.inventory[id].length)delete u.inventory[id];return true;}
function stacks(u){return Object.entries(u.inventory).flatMap(([id,a])=>a.map(s=>({id,...s})).filter(s=>s.amount>0));}
function rollCondition(){const r=Math.random();return r<.08?"blessed":r<.16?"cursed":"normal";}
function embed(title,description){return new EmbedBuilder().setColor(0xE8A8D8).setTitle(title).setDescription(description).setFooter({text:"Molly • Economía"}).setTimestamp();}
function row(uid,action,opts){return new ActionRowBuilder().addComponents(opts.map(([v,label])=>new ButtonBuilder().setCustomId("econ:"+uid+":"+action+":"+v).setLabel(label).setStyle(ButtonStyle.Primary)));}
function inventoryText(u){const a=stacks(u);return a.length?a.map(s=>items[s.id].emoji+" **"+items[s.id].name+"** ×"+s.amount+conditionName(s.condition)+" · "+fmt(price(items[s.id].sell,s.condition))+" monedas").join("\n").slice(0,3900):"Tu inventario está vacío.";}
function cooldown(u,k){const ms=config.cooldowns[k]||600000;return Math.max(0,ms-(Date.now()-(u.cooldowns[k]||0)));}
function setCooldown(u,k){u.cooldowns[k]=Date.now();}
function start(g,uid,type,title,description,pool){const s={guildId:g,userId:uid,type,title,description,pool,step:0,score:0,sequence:Array.from({length:3},()=>Math.random()<.5?"a":"b"),createdAt:Date.now()};sessions.set(g+":"+uid,s);return s;}
function sessionEmbed(s){return embed(s.title,s.description+"\n\n**Memoriza la secuencia:** "+s.sequence.map(x=>x.toUpperCase()).join(" → ")+"\n**Paso "+(s.step+1)+"/3** · Aciertos: "+s.score+"\nRepite la secuencia con los botones.");}
function reward(u,id){const c=rollCondition();add(u,id,c);return items[id].emoji+" **"+items[id].name+conditionName(c)+"**";}
function chooseReward(session){const r=Math.random();if(r<0.01)return "cracked_crown";if(r<0.035)return "starlight_relic";return session.pool[Math.floor(Math.random()*session.pool.length)];}

export const economySlashCommands=[
 new SlashCommandBuilder().setName("economy").setDescription("Ver la guía de la economía de Molly"),
 new SlashCommandBuilder().setName("balance").setDescription("Consultar tu saldo"),
 new SlashCommandBuilder().setName("inventory").setDescription("Consultar tu inventario"),
 new SlashCommandBuilder().setName("work").setDescription("Iniciar un trabajo interactivo").addStringOption(o=>o.setName("puesto").setDescription("Elige tu trabajo").setRequired(false).addChoices({name:"Herrero",value:"blacksmith"},{name:"Panadero",value:"baker"},{name:"Jardinero",value:"gardener"},{name:"Mensajero",value:"courier"})),
 new SlashCommandBuilder().setName("mine").setDescription("Minar (requiere un pico)"),
 new SlashCommandBuilder().setName("fish").setDescription("Pescar (requiere una caña)"),
 new SlashCommandBuilder().setName("gather").setDescription("Recolectar recursos (requiere una bolsa)"),
 new SlashCommandBuilder().setName("shop").setDescription("Visitar la tienda de objetos"),
 new SlashCommandBuilder().setName("buy").setDescription("Comprar un objeto").addStringOption(o=>o.setName("objeto").setDescription("Objeto").setRequired(true).addChoices(...Object.entries(items).filter(([,v])=>v.price>0).map(([k,v])=>({name:v.name,value:k})))),
 new SlashCommandBuilder().setName("sell").setDescription("Ofrecer objetos al vendedor"),
 new SlashCommandBuilder().setName("crime").setDescription("Aventura ficticia interactiva").addStringOption(o=>o.setName("actividad").setDescription("Elige una aventura").setRequired(true).addChoices({name:"Travesura",value:"prank"},{name:"Paquete misterioso",value:"courier"},{name:"Acertijo de la bóveda",value:"vault"},{name:"Misterio del museo",value:"museum"})),
 new SlashCommandBuilder().setName("daily").setDescription("Reclamar tu recompensa diaria"),
 new SlashCommandBuilder().setName("economy-top").setDescription("Clasificación de monedas"),
 new SlashCommandBuilder().setName("market").setDescription("Mercado negro nocturno").addSubcommand(s=>s.setName("view").setDescription("Ver el mercado abierto")).addSubcommand(s=>s.setName("channel").setDescription("Configurar canal de aparición").addChannelOption(o=>o.setName("canal").setDescription("Canal de anuncios").setRequired(true)))
].map(x=>x.toJSON());

export async function handleEconomySlash(i){
 if(!i.isChatInputCommand())return false;
 const n=i.commandName;if(!["economy","balance","inventory","work","mine","fish","gather","shop","buy","sell","crime","daily","economy-top","market"].includes(n))return false;
 if(!i.guild){await i.reply({content:"La economía solo funciona en servidores.",ephemeral:true});return true;}
 const g=i.guild.id,uid=i.user.id,u=user(g,uid);
 if(n==="economy")await i.reply({embeds:[embed("📖 Economía de Molly","**Comandos:** /balance · /inventory · /work · /mine · /fish · /gather · /shop · /buy · /sell · /crime · /daily · /market · /economy-top\n\n**Trabajos:** Herrero, panadero, jardinero y mensajero.\n**Herramientas:** pico para minar, caña para pescar y bolsa para recolectar.\n**Condiciones:** objetos normales, benditos y malditos.")],ephemeral:true});
 else if(n==="balance")await i.reply({embeds:[embed("🪙 Tu saldo","Tienes **"+fmt(u.coins)+" monedas**.")]});
 else if(n==="inventory")await i.reply({embeds:[embed("🎒 Tu inventario",inventoryText(u))]});
 else if(n==="shop"){const opts=Object.entries(items).filter(([,v])=>v.price>0).map(([id,v])=>({label:v.name,value:id,description:fmt(v.price)+" monedas · "+v.description}));const menu=new StringSelectMenuBuilder().setCustomId("econ:"+uid+":buy:select").setPlaceholder("Selecciona un objeto").addOptions(opts);await i.reply({embeds:[embed("🏪 Tienda de Molly",opts.map(o=>"• **"+o.label+"** — "+o.description.split(" · ")[0]).join("\n"))],components:[new ActionRowBuilder().addComponents(menu)]});}
 else if(n==="buy"){const id=i.options.getString("objeto"),it=items[id];if(!it||!it.price||u.coins<it.price)await i.reply({content:"No puedes comprarlo o no tienes suficientes monedas.",ephemeral:true});else{u.coins-=it.price;add(u,id);await i.reply({embeds:[embed("🛍️ Compra realizada","Compraste **"+it.name+"** por "+fmt(it.price)+" monedas.")]});}}
 else if(n==="work"||n==="mine"||n==="fish"||n==="gather"){
  const tool=n==="mine"?"rusty_pickaxe":n==="fish"?"willow_rod":n==="gather"?"canvas_bag":null;
  if(tool&&!count(u,tool))await i.reply({content:"Necesitas "+items[tool].emoji+" **"+items[tool].name+"**. Consíguelo en /shop.",ephemeral:true});
  else if(cooldown(u,n))await i.reply({content:"⏳ Podrás volver <t:"+Math.ceil((Date.now()+cooldown(u,n))/1000)+":R>.",ephemeral:true});
  else{
   const title=n==="work"?"🧰 Turno de trabajo":n==="mine"?"⛏️ Mina de cristal":n==="fish"?"🎣 Río de los sauces":"🌿 Bosque de los susurros";
   const desc=n==="work"?"Completa tres decisiones en el taller para conseguir un objeto.":n==="mine"?"Busca una veta estable entre las formaciones de cristal.":n==="fish"?"Observa la corriente y elige dónde lanzar la caña.":"Encuentra recursos en el bosque.";
   const pool=n==="work"?["iron_ingot","forest_herb","sealed_letter"]:n==="mine"?["copper_ore","silver_ore","moonstone"]:n==="fish"?["river_fish","golden_koi","moonstone"]:["forest_herb","sealed_letter","moonstone"];
   const job=n==="work"?(i.options.getString("puesto")||"blacksmith"):null;const jobNames={blacksmith:"Herrero",baker:"Panadero",gardener:"Jardinero",courier:"Mensajero"};const jobPools={blacksmith:["iron_ingot","silver_ore"],baker:["honey_bread","sealed_letter"],gardener:["blue_flower","forest_herb"],courier:["sealed_letter","parcel"]};const ss=start(g,uid,n,n==="work"?"🧰 "+jobNames[job]:""+title,n==="work"?"Completa el turno de "+jobNames[job]+".":desc,n==="work"?(jobPools[job]||jobPools.blacksmith):pool);await i.reply({embeds:[sessionEmbed(ss)],components:[row(uid,"step",[["a","Opción A"],["b","Opción B"]])]});
  }
 }
 else if(n==="crime"){
  if(cooldown(u,"crime"))await i.reply({content:"⏳ Esta aventura estará disponible <t:"+Math.ceil((Date.now()+cooldown(u,"crime"))/1000)+":R>.",ephemeral:true});
  else{const type=i.options.getString("actividad"),names={prank:"🎭 Travesura",courier:"📦 Paquete misterioso",vault:"🧩 Acertijo de la bóveda",museum:"🏛️ Misterio del museo"},desc={prank:"Una travesura ficticia y sin daño: supera tres decisiones.",courier:"Un encargo de fantasía: sigue las pistas para entregar un paquete.",vault:"Resuelve un acertijo de lógica en una bóveda imaginaria.",museum:"Investiga un misterio ficticio en el museo y encuentra la pista correcta."};const s=start(g,uid,"crime",names[type],desc[type],["sealed_letter","moonstone","starlight_relic"]);await i.reply({embeds:[sessionEmbed(s)],components:[row(uid,"step",[["a","Opción A"],["b","Opción B"]])]});}
 }
 else if(n==="sell"){const a=stacks(u).filter(s=>items[s.id]?.sell>0);if(!a.length)await i.reply({content:"No tienes objetos para vender.",ephemeral:true});else{const opts=a.slice(0,25).map(s=>({label:items[s.id].name+" ×"+s.amount,value:s.id+":"+s.condition,description:conditionName(s.condition)+" · "+fmt(price(items[s.id].sell,s.condition))+" monedas"}));await i.reply({embeds:[embed("💰 Vendedor ambulante","Selecciona un objeto. El vendedor tiene sus propios gustos y puede rechazar objetos malditos.")],components:[new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId("econ:"+uid+":sell:select").setPlaceholder("Ofrecer un objeto").addOptions(opts))]});}}
 else if(n==="daily"){const left=86400000-(Date.now()-u.dailyAt);if(left>0)await i.reply({content:"🎁 Ya reclamaste tu recompensa. Vuelve <t:"+Math.ceil((Date.now()+left)/1000)+":R>.",ephemeral:true});else{const coins=180+Math.floor(Math.random()*171);u.coins+=coins;u.dailyAt=Date.now();u.stats.dailyClaims++;let extra="";if(Math.random()<.04){extra="\n✨ "+reward(u,"starlight_relic");}await i.reply({embeds:[embed("🎁 Recompensa diaria","Recibiste **"+fmt(coins)+" monedas**."+extra)]});}}
 else if(n==="economy-top"){const a=Object.entries(guild(g).users).sort((x,y)=>y[1].coins-x[1].coins).slice(0,10);await i.reply({embeds:[embed("🏆 Clasificación económica",a.map(([id,v],k)=>"**"+(k+1)+".** <@"+id+"> — "+fmt(v.coins)).join("\n")||"Aún no hay datos.")]});}
 else if(n==="market"){if(i.options.getSubcommand()==="channel"){if(!i.memberPermissions?.has(PermissionFlagsBits.ManageGuild))await i.reply({content:"Necesitas Administrar servidor.",ephemeral:true});else{const ch=i.options.getChannel("canal");guild(g).marketChannelId=ch.id;await i.reply({content:"✅ Canal del mercado configurado: "+ch,ephemeral:true});}}else{const m=guild(g).market;if(!m||m.endsAt<Date.now())await i.reply({content:"🌙 El mercado negro está cerrado. Puede aparecer durante la noche.",ephemeral:true});else{const opts=m.stock.map(id=>({label:items[id].name,value:id,description:fmt(({mystery_crate:850,moonstone:720,lucky_charm:900,starlight_relic:2500,cracked_crown:3600})[id]||items[id].price*1.4)+" monedas"}));await i.reply({embeds:[embed("🌑 Mercado negro","El vendedor se irá <t:"+Math.ceil(m.endsAt/1000)+":R>.")],components:[new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId("econ:"+uid+":blackmarket:select").setPlaceholder("Comprar un objeto raro").addOptions(opts))],ephemeral:true});}}}
 save();return true;
}

export async function handleEconomyPrefix(message,command,args=[]){
 const aliases=["balance","bal","inventory","inv","work","mine","minar","fish","pescar","gather","recolectar","shop","tienda","buy","comprar","sell","vender","crime","crimen","econ-daily","economy","economia","market","mercado","economy-top","topmoney"];
 if(!aliases.includes(command))return false;
 if(!message.guild){await message.reply("La economía solo funciona en servidores.");return true;}
 const g=message.guild.id,uid=message.author.id,u=user(g,uid);
 if(["economy","economia"].includes(command))await message.reply("📖 Economía: m;balance · m;inventory · m;work [blacksmith/baker/gardener/courier] · m;mine · m;fish · m;gather · m;shop · m;buy ID · m;sell ID · m;crime [prank/courier/vault/museum] · m;econ-daily · m;market · m;topmoney.");
 else if(["balance","bal"].includes(command))await message.reply({embeds:[embed("🪙 Tu saldo","Tienes **"+fmt(u.coins)+" monedas**.")]});
 else if(["inventory","inv"].includes(command))await message.reply({embeds:[embed("🎒 Tu inventario",inventoryText(u))]});
 else if(["shop","tienda"].includes(command))await message.reply("🏪 Tienda:\n"+Object.entries(items).filter(([,v])=>v.price>0).map(([id,v])=>id+" · "+v.name+" — "+fmt(v.price)).join("\n")+"\nCompra con m;buy ID.");
 else if(["buy","comprar"].includes(command)){const id=args[0],it=items[id];if(!it||!it.price)await message.reply("Indica un ID válido. Usa m;shop.");else if(u.coins<it.price)await message.reply("No tienes suficientes monedas.");else{u.coins-=it.price;add(u,id);await message.reply("🛍️ Compraste **"+it.name+"**.");}}
 else if(["sell","vender"].includes(command)){const id=args[0],ss=(u.inventory[id]||[])[0];if(!ss)await message.reply("No tienes ese objeto. Usa m;inventory.");else if(ss.condition==="cursed"&&Math.random()<.45)await message.reply("🧤 El vendedor rechaza el objeto: «No quiero tratar con algo así».");else{take(u,id,ss.condition);const value=price(items[id].sell,ss.condition);u.coins+=value;u.stats.sold++;await message.reply("🤝 "+merchantComment(id,ss.condition)+"\nTe paga **"+fmt(value)+" monedas**.");}}
 else if(["econ-daily"].includes(command)){const left=86400000-(Date.now()-u.dailyAt);if(left>0)await message.reply("🎁 Ya reclamaste tu recompensa diaria.");else{const coins=180+Math.floor(Math.random()*171);u.coins+=coins;u.dailyAt=Date.now();u.stats.dailyClaims++;await message.reply("🎁 Recibiste **"+fmt(coins)+" monedas**.");}}
 else if(["market","mercado"].includes(command)){const m=guild(g).market;if(!m||m.endsAt<Date.now())await message.reply("🌙 El mercado negro está cerrado.");else{const costs={mystery_crate:850,moonstone:720,lucky_charm:900,starlight_relic:2500};const opts=m.stock.map(id=>({label:items[id].name,value:id,description:fmt(costs[id]||Math.round(items[id].price*1.4))+" monedas"}));await message.reply({embeds:[embed("🌑 Mercado negro","El vendedor se marchará <t:"+Math.ceil(m.endsAt/1000)+":R>. Elige un objeto.")],components:[new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId("econ:"+uid+":blackmarket:select").setPlaceholder("Comprar un objeto especial").addOptions(opts))]});}}
 else if(["economy-top","topmoney"].includes(command)){const a=Object.entries(guild(g).users).sort((x,y)=>y[1].coins-x[1].coins).slice(0,10);await message.reply(a.map(([id,v],k)=>(k+1)+". <@"+id+"> — "+fmt(v.coins)).join("\n")||"Aún no hay datos.");}
 else {
  const type=["minar"].includes(command)?"mine":["pescar"].includes(command)?"fish":["recolectar"].includes(command)?"gather":["crimen"].includes(command)?"crime":command;
  const tool=type==="mine"?"rusty_pickaxe":type==="fish"?"willow_rod":type==="gather"?"canvas_bag":null;
  if(tool&&!count(u,tool))await message.reply("Necesitas "+items[tool].emoji+" "+items[tool].name+". Consíguelo en m;shop.");
  else if(cooldown(u,type))await message.reply("⏳ Esta actividad todavía está en descanso.");
  else{
   const crime=args[0]||"prank",names={prank:"🎭 Travesura",courier:"📦 Paquete misterioso",vault:"🧩 Acertijo de la bóveda",museum:"🏛️ Misterio del museo"};
   const title=type==="work"?"🧰 Turno de trabajo":type==="mine"?"⛏️ Mina de cristal":type==="fish"?"🎣 Río de los sauces":type==="gather"?"🌿 Bosque de los susurros":names[crime]||names.prank;
   const job=args[0]||"blacksmith",jobNames={blacksmith:"Herrero",baker:"Panadero",gardener:"Jardinero",courier:"Mensajero"},jobPools={blacksmith:["iron_ingot","silver_ore"],baker:["honey_bread","sealed_letter"],gardener:["blue_flower","forest_herb"],courier:["sealed_letter","parcel"]};const pool=type==="work"?(jobPools[job]||jobPools.blacksmith):type==="mine"?["copper_ore","silver_ore","moonstone"]:type==="fish"?["river_fish","golden_koi","moonstone"]:type==="gather"?["forest_herb","sealed_letter","moonstone"]:["sealed_letter","moonstone","starlight_relic"];
   const ss=start(g,uid,type,type==="work"?"🧰 "+(jobNames[job]||"Herrero"):title,"Completa el turno interactivo. Repite la secuencia de memoria.",pool);
   await message.reply({embeds:[sessionEmbed(ss)],components:[row(uid,"step",[["a","Opción A"],["b","Opción B"]])]});
  }
 }
 save();return true;
}

function economyDashboardCategoryRow(){return new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId("molly_dash_category").setPlaceholder("1 · Cambiar sección del dashboard").addOptions([{label:"General",value:"general"},{label:"XP y rangos",value:"xp"},{label:"Comunidad",value:"community"},{label:"Seguridad y moderación",value:"security"},{label:"Herramientas",value:"tools"},{label:"Tickets",value:"tickets"},{label:"Economía",value:"economy",default:true},{label:"Comandos Slash · 1",value:"commands"},{label:"Comandos Slash · 2",value:"commands2"}]));}
export async function handleEconomyDashboardInteraction(i){
 if(!i.customId?.startsWith("econ_dash_"))return false;
 if(!i.guild||!i.memberPermissions?.has(PermissionFlagsBits.ManageGuild)){
  await i.reply({content:"Necesitas Gestionar servidor para configurar la economía.",ephemeral:true});return true;
 }
 const d=guild(i.guild.id);
 if(i.isStringSelectMenu()&&i.customId==="econ_dash_target"){
  const target=i.values[0];
  const embed= new EmbedBuilder().setColor(0xE8A8D8).setTitle("🪙 Molly • Economía")
   .setDescription("**Mercado nocturno:** "+(config.market?.enabled?"Activado":"Desactivado")+"\n**Canal de anuncios:** "+(d.marketChannelId?"<#"+d.marketChannelId+">":"Sin configurar")+"\n**Horario:** puede aparecer entre las 20:00 y las 05:00 (hora de Colombia).");
  const rows=[economyDashboardCategoryRow()];
  if(target==="market_channel")rows.push(new ActionRowBuilder().addComponents(new ChannelSelectMenuBuilder().setCustomId("econ_dash_channel").setPlaceholder("Selecciona el canal de anuncios").setChannelTypes(ChannelType.GuildText)));
  rows.push(new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("econ_dash_toggle_market").setLabel(config.market?.enabled?"Desactivar mercado":"Activar mercado").setStyle(config.market?.enabled?ButtonStyle.Danger:ButtonStyle.Success)));
  await i.update({embeds:[embed],components:rows});return true;
 }
 if(i.isChannelSelectMenu()&&i.customId==="econ_dash_channel"){
  const ch=await i.guild.channels.fetch(i.values[0]).catch(()=>null);
  if(!ch?.isTextBased()||ch.type!==ChannelType.GuildText){await i.reply({content:"Selecciona un canal de texto válido.",ephemeral:true});return true;}
  d.marketChannelId=ch.id;save();
  await i.update({embeds:[new EmbedBuilder().setColor(0xE8A8D8).setTitle("🪙 Molly • Economía").setDescription("Canal del mercado nocturno: "+ch+"\nMercado: "+(config.market?.enabled?"Activado":"Desactivado"))],components:[economyDashboardCategoryRow(),new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("econ_dash_toggle_market").setLabel(config.market?.enabled?"Desactivar mercado":"Activar mercado").setStyle(config.market?.enabled?ButtonStyle.Danger:ButtonStyle.Success))]});return true;
 }
 if(i.isButton()&&i.customId==="econ_dash_toggle_market"){
  config.market ||= {...defaultConfig.market};config.market.enabled=!config.market.enabled;saveConfig();
  await i.update({embeds:[new EmbedBuilder().setColor(0xE8A8D8).setTitle("🪙 Molly • Economía").setDescription("Mercado nocturno: **"+(config.market.enabled?"Activado":"Desactivado")+"**\nCanal: "+(d.marketChannelId?"<#"+d.marketChannelId+">":"Sin configurar"))],components:[new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("econ_dash_toggle_market").setLabel(config.market.enabled?"Desactivar mercado":"Activar mercado").setStyle(config.market.enabled?ButtonStyle.Danger:ButtonStyle.Success))]});return true;
 }
 return false;
}

export async function handleEconomyComponent(i){
 if(!i.customId?.startsWith("econ:"))return false;
 const [,uid,action,value]=i.customId.split(":");
 if(i.user.id!==uid){await i.reply({content:"Este menú pertenece a otra persona.",ephemeral:true});return true;}
 if(!i.guild){await i.reply({content:"Solo funciona en un servidor.",ephemeral:true});return true;}
 const u=user(i.guild.id,uid),g=guild(i.guild.id);
 if(i.isStringSelectMenu()){
  const val=i.values[0];
  if(action==="buy"){const it=items[val];if(!it||!it.price||u.coins<it.price){await i.reply({content:"No puedes comprarlo o te faltan monedas.",ephemeral:true});return true;}u.coins-=it.price;add(u,val);await i.update({embeds:[embed("🛍️ Compra realizada","Compraste **"+it.name+"**.")],components:[]});}
  else if(action==="sell"){const [id,c]=val.split(":");if(c==="cursed"&&Math.random()<.45){await i.update({embeds:[embed("🧤 Oferta rechazada","«No, gracias. Esa pieza trae mala suerte».")],components:[]});return true;}if(!take(u,id,c)){await i.reply({content:"Ese objeto ya no está disponible.",ephemeral:true});return true;}const v=price(items[id].sell,c);u.coins+=v;u.stats.sold++;await i.update({embeds:[embed("🤝 Trato cerrado",merchantComment(id,c)+"\nCompra "+items[id].name+conditionName(c)+" por **"+fmt(v)+" monedas**.")] ,components:[]});}
  else if(action==="blackmarket"){const m=g.market,it=items[val],v=({mystery_crate:850,moonstone:720,lucky_charm:900,starlight_relic:2500})[val]||Math.round(it.price*1.4);if(!m||m.endsAt<Date.now()||!m.stock.includes(val)){await i.reply({content:"El vendedor ya se marchó o agotó ese objeto.",ephemeral:true});return true;}if(u.coins<v){await i.reply({content:"No tienes suficientes monedas.",ephemeral:true});return true;}u.coins-=v;add(u,val);m.stock=m.stock.filter(x=>x!==val);await i.update({embeds:[embed("🌑 Compra especial","Conseguiste **"+it.name+"** por "+fmt(v)+" monedas.")] ,components:[]});}
  save();return true;
 }
 if(i.isButton()&&action==="step"){
  const s=sessions.get(i.guild.id+":"+uid);if(!s||Date.now()-s.createdAt>180000){sessions.delete(i.guild.id+":"+uid);await i.reply({content:"La actividad expiró. Inicia otra.",ephemeral:true});return true;}
  if(value===s.sequence[s.step])s.score++;s.step++;if(s.step<3){await i.update({embeds:[sessionEmbed(s)],components:[row(uid,"step",[["a","Elegir A"],["b","Elegir B"]])]});return true;}
  sessions.delete(i.guild.id+":"+uid);if(s.score<2){setCooldown(u,s.type);save();await i.update({embeds:[embed("🌧️ Actividad terminada","Esta vez no conseguiste un objeto. Puedes intentarlo cuando termine el descanso.")],components:[]});return true;}
  const id=chooseReward(s);let desc="Conseguiste "+reward(u,id)+".";if(s.type==="work"){u.coins+=90;u.stats.jobs++;setCooldown(u,"work");desc+="\nTambién ganaste **90 monedas**.";}if(s.type==="mine"){u.stats.mined++;setCooldown(u,"mine");}if(s.type==="fish"){u.stats.fished++;setCooldown(u,"fish");}if(s.type==="gather"){u.stats.gathered++;setCooldown(u,"gather");}if(s.type==="crime"){u.stats.crimes++;setCooldown(u,"crime");if(Math.random()<.15){u.coins=Math.max(0,u.coins-30);desc+="\nLa aventura tuvo un pequeño coste de 30 monedas.";}}
  save();await i.update({embeds:[embed("🎉 Actividad completada",desc)],components:[]});return true;
 }
 return true;
}

export function getEconomyProfileSummary(guildId, userId) {
 const u=user(guildId,userId);
 return {
  coins:u.coins,
  items:stacks(u).reduce((sum,item)=>sum+item.amount,0),
  jobs:Number(u.stats.jobs)||0,
  mined:Number(u.stats.mined)||0,
  fished:Number(u.stats.fished)||0,
  gathered:Number(u.stats.gathered)||0,
  adventures:Number(u.stats.crimes)||0,
  dailyClaims:Number(u.stats.dailyClaims)||0,
  sold:Number(u.stats.sold)||0
 };
}

export function startEconomyEvents(client){
 if(globalThis.__mollyEconomyTimer)clearInterval(globalThis.__mollyEconomyTimer);
 globalThis.__mollyEconomyTimer=setInterval(async()=>{
  const hour=Number(new Intl.DateTimeFormat("en-US",{timeZone:"America/Bogota",hour:"2-digit",hourCycle:"h23"}).format(new Date()));
  if(hour<20&&hour>=5)return;
  for(const g of client.guilds.cache.values()){
   const d=guild(g.id);if(d.market&&d.market.endsAt<=Date.now()){d.market=null;save();}
   if(!config.market?.enabled||!d.marketChannelId||d.market||Date.now()-d.lastMarketCheck<600000)continue;
   d.lastMarketCheck=Date.now();if(Math.random()>(config.market?.chancePerCheck??.002))continue;
   const ch=await g.channels.fetch(d.marketChannelId).catch(()=>null);if(!ch?.isTextBased())continue;
   const stock=["mystery_crate","moonstone","lucky_charm","starlight_relic","cracked_crown"].sort(()=>Math.random()-.5).slice(0,3);
   d.market={endsAt:Date.now()+300000,stock};save();
   await ch.send({embeds:[embed("🌑 ¡Apareció el mercado negro!","Un vendedor misterioso llegó. Tienes **5 minutos** antes de que desaparezca. Usa /market view.")] }).catch(()=>{});
   setTimeout(()=>{const current=guild(g.id);if(current.market&&current.market.endsAt<=Date.now()){current.market=null;save();}},300000);
  }
 },60000);
}
