import fs from "node:fs";
import path from "node:path";
import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, ChannelSelectMenuBuilder, EmbedBuilder,
  ModalBuilder, PermissionFlagsBits, TextInputBuilder, TextInputStyle,
  SlashCommandBuilder
} from "discord.js";

const FILE = path.resolve("./community-engagement.json");
function load() { try { const x=JSON.parse(fs.readFileSync(FILE,"utf8")); return x&&typeof x==="object"?x:{guilds:{}}; } catch { return {guilds:{}}; } }
const store=load();
function save(){const tmp=FILE+".tmp";try{fs.writeFileSync(tmp,JSON.stringify(store,null,2));fs.renameSync(tmp,FILE);return true;}catch(e){try{fs.unlinkSync(tmp);}catch{}console.error("[MOLLY] No se pudo guardar community-engagement.json:",e);return false;}}
function guildData(id){store.guilds||={};store.guilds[id]||={application:{questions:[],submissions:[],channelId:null,title:"Formulario de Molly",description:"Responde con sinceridad.",enabled:false},invites:{enabled:false,channelId:null,joinMessage:"🌷 {member} llegó gracias a {inviter}.",leaveMessage:"🍃 {member} salió del servidor. Invitó: {inviter}.",joins:{},leaves:{},inviterStats:{}}};const d=store.guilds[id];d.application||={questions:[],submissions:[],channelId:null,title:"Formulario de Molly",description:"Responde con sinceridad.",enabled:false};d.application.questions||=[];d.application.submissions||=[];d.application.sessions||={};d.invites||={enabled:false,joins:{},leaves:{},inviterStats:{}};d.invites.joins||={};d.invites.leaves||={};d.invites.inviterStats||={};return d;}
const admin=i=>Boolean(i.memberPermissions?.has(PermissionFlagsBits.Administrator)||i.memberPermissions?.has(PermissionFlagsBits.ManageGuild));
const em=(title,description)=>new EmbedBuilder().setColor(0xE8A8D8).setTitle(title).setDescription(description).setFooter({text:"Molly • Comunidad"});
const safe=(s,n=1000)=>String(s||"").slice(0,n);
function fill(template,member,inviter,invite,stats){return String(template||"").replace(/\{(member|username|userId|server|inviter|inviterId|inviteCode|inviteUses|inviterInvites|joins|leaves)\}/gi,(m,k)=>({member:"<@"+member.id+">",username:member.user.username,userId:member.id,server:member.guild.name,inviter:inviter?"<@"+inviter.id+">":"Desconocido",inviterId:inviter?.id||"desconocido",inviteCode:invite?.code||"desconocido",inviteUses:String(invite?.uses??"—"),inviterInvites:String(stats?.uses||0),joins:String(stats?.joins||0),leaves:String(stats?.leaves||0)})[k]??m);}
const inviteCache=new Map();
export const engagementSlashCommands=[
 new SlashCommandBuilder().setName("apply").setDescription("Formularios y postulaciones de la comunidad").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
  .addSubcommand(s=>s.setName("editar").setDescription("Abrir el editor interactivo del formulario"))
  .addSubcommand(s=>s.setName("publicar").setDescription("Publicar o actualizar el panel de postulaciones"))
  .addSubcommand(s=>s.setName("revisar").setDescription("Ver postulaciones pendientes")),
 new SlashCommandBuilder().setName("invites").setDescription("Seguimiento de invitaciones del servidor")
  .addSubcommand(s=>s.setName("configurar").setDescription("Configurar los mensajes de entradas y salidas").addChannelOption(o=>o.setName("canal").setDescription("Canal de registro").addChannelTypes(ChannelType.GuildText).setRequired(true)).addStringOption(o=>o.setName("entrada").setDescription("Mensaje al entrar; admite placeholders").setMaxLength(1500).setRequired(false)).addStringOption(o=>o.setName("salida").setDescription("Mensaje al salir; admite placeholders").setMaxLength(1500).setRequired(false)).addBooleanOption(o=>o.setName("activar").setDescription("Activar seguimiento").setRequired(false)))
  .addSubcommand(s=>s.setName("estado").setDescription("Ver estadísticas de invitaciones"))
].map(x=>x.toJSON());

export async function startEngagementTracking(client){
 for(const guild of client.guilds.cache.values()){
  try{inviteCache.set(guild.id,await guild.invites.fetch());}catch(e){console.warn("[MOLLY] No pude leer invitaciones de "+guild.id+"; revisa Gestionar servidor:",e.message);}
 }
 client.on("inviteCreate",invite=>{const cached=inviteCache.get(invite.guild.id)||new Map();cached.set(invite.code,invite);inviteCache.set(invite.guild.id,cached);});
 client.on("inviteDelete",invite=>{const cached=inviteCache.get(invite.guild.id);cached?.delete(invite.code);});
}
export async function handleEngagementMemberAdd(member){
 const d=guildData(member.guild.id),cfg=d.invites;
 let fresh=null,used=null,inviter=null;
 try{
  fresh=await member.guild.invites.fetch();
  const before=inviteCache.get(member.guild.id);
  if(before){used=fresh.find(inv=>Number(inv.uses||0)>Number(before.get(inv.code)?.uses||0))||null;}
  inviteCache.set(member.guild.id,fresh);
  if(used?.inviter)inviter=used.inviter;
 }catch(e){console.warn("[MOLLY] No se pudo atribuir la invitación:",e.message);}
 const key=inviter?.id||"unknown";
 cfg.joins[member.id]={at:Date.now(),inviterId:inviter?.id||null,code:used?.code||null};
 cfg.inviterStats[key]||={uses:0,joins:0,leaves:0};
 cfg.inviterStats[key].joins++;
 if(inviter)cfg.inviterStats[key].uses++;
 save();
 if(cfg.enabled&&cfg.channelId){const ch=await member.guild.channels.fetch(cfg.channelId).catch(()=>null);if(ch?.isTextBased()){const text=fill(cfg.joinMessage,member,inviter,used,cfg.inviterStats[key]);await ch.send({content:text,allowedMentions:{users:[member.id,...(inviter?[inviter.id]:[])]}}).catch(()=>{});}}
}
export async function handleEngagementMemberRemove(member){
 const d=guildData(member.guild.id),cfg=d.invites,record=cfg.joins[member.id]||{};
 const key=record.inviterId||"unknown";cfg.leaves[member.id]={at:Date.now(),inviterId:record.inviterId||null};
 cfg.inviterStats[key]||={uses:0,joins:0,leaves:0};cfg.inviterStats[key].leaves++;
 save();
 if(cfg.enabled&&cfg.channelId){const ch=await member.guild.channels.fetch(cfg.channelId).catch(()=>null);if(ch?.isTextBased()){const inviter=record.inviterId?await member.client.users.fetch(record.inviterId).catch(()=>null):null;const text=fill(cfg.leaveMessage,member,inviter,{code:record.code},cfg.inviterStats[key]);await ch.send({content:text,allowedMentions:{users:inviter?[inviter.id]:[]}}).catch(()=>{});}}
}
function applicationPanel(d,guildId){return {embeds:[em("📝 "+d.title,d.description+"\n\n**"+d.questions.length+" preguntas** · Respuestas privadas por mensaje directo.\n\nPulsa el botón para iniciar el formulario. Molly te enviará las preguntas una por una.")],components:[new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("molly_apply_start:"+guildId).setLabel("📝 Iniciar formulario").setStyle(ButtonStyle.Primary))]};}
function applicationEditor(app){
 const preview=app.questions.length?app.questions.slice(0,18).map((q,n)=>"**"+(n+1)+".** "+q).join("\n"):"Todavía no agregaste preguntas.";
 const more=app.questions.length>18?"\n… y "+(app.questions.length-18)+" preguntas más.":"";
 const rows=[
  new ActionRowBuilder().addComponents(
   new ButtonBuilder().setCustomId("molly_apply_editor_add").setLabel("➕ Agregar pregunta").setStyle(ButtonStyle.Success),
   new ButtonBuilder().setCustomId("molly_apply_editor_details").setLabel("✏️ Editar título y descripción").setStyle(ButtonStyle.Primary)
  ),
  new ActionRowBuilder().addComponents(
   new ButtonBuilder().setCustomId("molly_apply_editor_remove").setLabel("➖ Quitar última pregunta").setStyle(ButtonStyle.Secondary).setDisabled(!app.questions.length),
   new ButtonBuilder().setCustomId("molly_apply_editor_clear").setLabel("🗑️ Borrar preguntas").setStyle(ButtonStyle.Danger).setDisabled(!app.questions.length),
   new ButtonBuilder().setCustomId("molly_apply_editor_publish").setLabel("📢 Publicar formulario").setStyle(ButtonStyle.Success).setDisabled(!app.questions.length)
  )
 ];
 return {embeds:[em("📝 Editor de formularios · Molly","**"+safe(app.title,180)+"**\n"+safe(app.description,900)+"\n\n**Preguntas ("+app.questions.length+"):**\n"+preview+more+"\n\nPodés agregar todas las preguntas que necesites. Cada respuesta se solicitará por privado, de a una.")],components:rows};
}
function applicationQuestionMessage(app,guildId,session,index){
 const q=app.questions[index];
 return {embeds:[em("📝 "+safe(app.title,180),"**Pregunta "+(index+1)+" de "+app.questions.length+"**\n\n"+q+"\n\nRespondé esta pregunta para continuar. Tus respuestas son privadas.")],components:[new ActionRowBuilder().addComponents(
  new ButtonBuilder().setCustomId("molly_apply_answer:"+guildId+":"+index+":"+session.id).setLabel("✍️ Responder pregunta").setStyle(ButtonStyle.Primary),
  new ButtonBuilder().setCustomId("molly_apply_cancel:"+guildId).setLabel("✖️ Cancelar formulario").setStyle(ButtonStyle.Danger)
 )]};
}
async function publishApplication(i,d){
 const channel=d.application.channelId?await i.guild.channels.fetch(d.application.channelId).catch(()=>null):null;
 if(!channel?.isTextBased()){await i.reply({content:"Configura primero un canal válido con /apply setup.",ephemeral:true});return;}
 const sent=await channel.send(applicationPanel(d.application,i.guild.id));d.application.panelMessageId=sent.id;save();
 await i.reply({content:"✅ Panel de postulaciones publicado en "+channel+".",ephemeral:true});
}
async function showReview(i,app){
 const pending=app.submissions.filter(x=>x.status==="pending").slice(0,10);
 if(!pending.length){await i.reply({content:"No hay postulaciones pendientes.",ephemeral:true});return;}
 const target=pending[0],desc=target.answers.map((a,n)=>"**"+(n+1)+". "+app.questions[n]+"**\n"+a).join("\n\n").slice(0,3800);
 const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("molly_apply_decide:"+target.id+":accepted").setLabel("Aceptar").setStyle(ButtonStyle.Success),new ButtonBuilder().setCustomId("molly_apply_decide:"+target.id+":rejected").setLabel("Rechazar").setStyle(ButtonStyle.Danger),new ButtonBuilder().setCustomId("molly_apply_next").setLabel("Siguiente").setStyle(ButtonStyle.Secondary));
 await i.reply({embeds:[em("📨 Postulación de "+target.username,desc+"\n\nEstado: pendiente · Enviada <t:"+Math.floor(target.createdAt/1000)+":R>")],components:[row],ephemeral:true});
}
export async function handleEngagementInteraction(i){
 if(i.isChatInputCommand()&&["apply","invites"].includes(i.commandName)){
  if(!i.guild){await i.reply({content:"Usá este comando dentro de un servidor.",ephemeral:true});return true;}
  const d=guildData(i.guild.id),sub=i.options.getSubcommand();
  if(i.commandName==="apply"){
   if(!admin(i)){await i.reply({content:"Necesitás Gestionar servidor para administrar postulaciones.",ephemeral:true});return true;}
   const app=d.application;
   if(sub==="setup"){const qs=i.options.getString("preguntas",true).split("\n").map(x=>x.trim()).filter(Boolean).slice(0,5);if(!qs.length){await i.reply({content:"Escribe al menos una pregunta.",ephemeral:true});return true;}app.title=i.options.getString("titulo",true);app.description=i.options.getString("descripcion")||"Responde con sinceridad.";app.channelId=i.options.getChannel("canal",true).id;app.questions=qs;app.enabled=true;save();await i.reply({content:"✅ Cuestionario guardado con "+qs.length+" pregunta(s). Ahora usa /apply publicar.",ephemeral:true});return true;}
   if(sub==="publicar"){await publishApplication(i,d);return true;}
   await showReview(i,app);return true;
  }
  if(sub==="configurar"){
   if(!admin(i)){await i.reply({content:"Necesitás Gestionar servidor.",ephemeral:true});return true;}
   d.invites.channelId=i.options.getChannel("canal",true).id;
   if(i.options.getString("entrada")!==null)d.invites.joinMessage=i.options.getString("entrada");
   if(i.options.getString("salida")!==null)d.invites.leaveMessage=i.options.getString("salida");
   const active=i.options.getBoolean("activar");if(active!==null)d.invites.enabled=active;else d.invites.enabled=true;
   save();await i.reply({content:"✅ Seguimiento de invitaciones "+(d.invites.enabled?"activado":"desactivado")+". Placeholders: {member}, {username}, {userId}, {server}, {inviter}, {inviterId}, {inviteCode}, {inviteUses}, {inviterInvites}, {joins}, {leaves}.",ephemeral:true});return true;
  }
  const stats=Object.entries(d.invites.inviterStats).sort((a,b)=>(b[1].joins||0)-(a[1].joins||0)).slice(0,10);
  await i.reply({embeds:[em("🔗 Invitaciones","Estado: "+(d.invites.enabled?"Activado":"Desactivado")+"\n"+(stats.map(([id,s],n)=>(n+1)+". "+(id==="unknown"?"Invitación desconocida":"<@"+id+">")+" · Entradas: "+s.joins+" · Salidas: "+s.leaves+" · Invitaciones atribuidas: "+s.uses).join("\n")||"Todavía no hay registros.") )],ephemeral:true});return true;
 }
 if(i.isButton()&&i.customId==="molly_apply_start"){
  if(!i.guild){await i.reply({content:"Este formulario solo funciona en un servidor.",ephemeral:true});return true;}
  const app=guildData(i.guild.id).application;if(!app.enabled||!app.questions.length){await i.reply({content:"El cuestionario no está disponible.",ephemeral:true});return true;}
  const modal=new ModalBuilder().setCustomId("molly_apply_submit").setTitle("Postulación · "+app.title.slice(0,30));
  app.questions.slice(0,5).forEach((q,n)=>modal.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("answer_"+n).setLabel(safe(q,45)).setStyle(TextInputStyle.Paragraph).setMaxLength(1000).setRequired(true))));
  await i.showModal(modal);return true;
 }
 if(i.isModalSubmit()&&i.customId==="molly_apply_submit"){
  if(!i.guild){await i.reply({content:"Formulario inválido.",ephemeral:true});return true;}
  const app=guildData(i.guild.id).application,answers=app.questions.slice(0,5).map((_,n)=>i.fields.getTextInputValue("answer_"+n).trim());
  const old=app.submissions.find(x=>x.userId===i.user.id&&x.status==="pending");if(old){await i.reply({content:"Ya tienes una postulación pendiente. El equipo debe revisarla antes de enviar otra.",ephemeral:true});return true;}
  app.submissions.push({id:Date.now().toString(36)+i.user.id.slice(-5),userId:i.user.id,username:i.user.username,answers,status:"pending",createdAt:Date.now()});save();
  await i.reply({content:"✅ Tu cuestionario se guardó correctamente. El equipo podrá revisarlo.",ephemeral:true});return true;
 }
 if(i.isButton()&&i.customId.startsWith("molly_apply_decide:")){
  if(!i.guild||!admin(i)){await i.reply({content:"Solo el equipo de administración puede revisar postulaciones.",ephemeral:true});return true;}
  const [,id,status]=i.customId.split(":"),app=guildData(i.guild.id).application,target=app.submissions.find(x=>x.id===id);
  if(!target){await i.reply({content:"No encontré esa postulación.",ephemeral:true});return true;}
  target.status=status;target.reviewedBy=i.user.id;target.reviewedAt=Date.now();save();
  await i.update({content:"✅ Postulación de <@"+target.userId+"> marcada como "+(status==="accepted"?"aceptada":"rechazada")+".",embeds:[],components:[]});return true;
 }
 if(i.isButton()&&i.customId==="molly_apply_next"){
  if(!i.guild||!admin(i)){await i.reply({content:"No tienes permiso para revisar.",ephemeral:true});return true;}
  const app=guildData(i.guild.id).application,pending=app.submissions.filter(x=>x.status==="pending");
  if(pending.length<=1){await i.update({content:"No hay más postulaciones pendientes.",embeds:[],components:[]});return true;}
  const next=pending[1],desc=next.answers.map((a,n)=>"**"+(n+1)+". "+app.questions[n]+"**\n"+a).join("\n\n").slice(0,3800);
  const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("molly_apply_decide:"+next.id+":accepted").setLabel("Aceptar").setStyle(ButtonStyle.Success),new ButtonBuilder().setCustomId("molly_apply_decide:"+next.id+":rejected").setLabel("Rechazar").setStyle(ButtonStyle.Danger),new ButtonBuilder().setCustomId("molly_apply_next").setLabel("Siguiente").setStyle(ButtonStyle.Secondary));
  await i.update({embeds:[em("📨 Postulación de "+next.username,desc)],components:[row]});return true;
 }
 return false;
}

const ACHIEVEMENTS=[
 {id:"first_message",label:"Primera charla",emoji:"🐣",description:"Envía tu primer mensaje",kind:"messages",at:1,pet:"🐥"},
 {id:"social_50",label:"Parte de la comunidad",emoji:"🐾",description:"Participa 50 veces",kind:"messages",at:50,pet:"🐱"},
 {id:"chat_250",label:"Corazón del servidor",emoji:"🌟",description:"Participa 250 veces",kind:"messages",at:250,pet:"🐰"},
 {id:"commands_25",label:"Explorador de Molly",emoji:"🧭",description:"Usa 25 comandos",kind:"commands",at:25,pet:"🦊"}
];
export function recordEngagement(guildId,userId,kind){
 if(!guildId||!userId)return null;
 const d=guildData(guildId);d.engagement||={};d.engagement[userId]||={messages:0,commands:0,achievements:[],pets:[]};
 const u=d.engagement[userId];if(kind==="message")u.messages++;if(kind==="command")u.commands++;
 const newly=[];
 for(const a of ACHIEVEMENTS){if(u[a.kind]>=a.at&&!u.achievements.includes(a.id)){u.achievements.push(a.id);if(!u.pets.includes(a.pet))u.pets.push(a.pet);newly.push(a);}}
 save();
 return {stats:u,unlocked:newly};
}
export function getEngagementProfile(guildId,userId){
 const u=guildData(guildId).engagement?.[userId]||{messages:0,commands:0,achievements:[],pets:[]};
 return {messages:u.messages||0,commands:u.commands||0,achievements:(u.achievements||[]).map(id=>ACHIEVEMENTS.find(a=>a.id===id)).filter(Boolean),pets:u.pets||[]};
}

export function engagementDashboardRows(guildId,target){
 const d=guildData(guildId),app=d.application,inv=d.invites;
 if(target==="apply")return [
  new ActionRowBuilder().addComponents(new ChannelSelectMenuBuilder().setCustomId("molly_engage_dash_apply_channel").setPlaceholder("Selecciona el canal de postulaciones").setChannelTypes(ChannelType.GuildText)),
  new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("molly_engage_dash_apply_edit").setLabel("Editar cuestionario").setStyle(ButtonStyle.Primary),new ButtonBuilder().setCustomId("molly_engage_dash_apply_publish").setLabel("Publicar panel").setStyle(ButtonStyle.Success),new ButtonBuilder().setCustomId("molly_engage_dash_apply_review").setLabel("Revisar respuestas").setStyle(ButtonStyle.Secondary))
 ];
 if(target==="invites")return [
  new ActionRowBuilder().addComponents(new ChannelSelectMenuBuilder().setCustomId("molly_engage_dash_invites_channel").setPlaceholder("Selecciona el canal de invitaciones").setChannelTypes(ChannelType.GuildText)),
  new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("molly_engage_dash_invites_edit").setLabel("Editar mensajes").setStyle(ButtonStyle.Primary),new ButtonBuilder().setCustomId("molly_engage_dash_invites_toggle").setLabel(inv.enabled?"Desactivar":"Activar").setStyle(inv.enabled?ButtonStyle.Danger:ButtonStyle.Success))
 ];
 return [];
}
export async function handleEngagementDashboardInteraction(i){
 if(!i.customId?.startsWith("molly_engage_dash_"))return false;
 if(!i.guild||!admin(i)){await i.reply({content:"Necesitás Gestionar servidor para configurar estos sistemas.",ephemeral:true});return true;}
 const d=guildData(i.guild.id);
 if(i.isChannelSelectMenu()){
  const target=i.customId.includes("apply")?"apply":"invites";
  if(target==="apply")d.application.channelId=i.values[0];else d.invites.channelId=i.values[0];
  save();await i.reply({content:"✅ Canal guardado.",ephemeral:true});return true;
 }
 if(i.isButton()&&i.customId==="molly_engage_dash_apply_edit"){
  const a=d.application,m=new ModalBuilder().setCustomId("molly_engage_dash_apply_modal").setTitle("Editar cuestionario");
  m.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("title").setLabel("Título").setStyle(TextInputStyle.Short).setMaxLength(180).setRequired(true).setValue(safe(a.title,180))),new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("description").setLabel("Descripción").setStyle(TextInputStyle.Paragraph).setMaxLength(900).setRequired(false).setValue(safe(a.description,900))),new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("questions").setLabel("Preguntas (una por línea, máximo cinco)").setStyle(TextInputStyle.Paragraph).setMaxLength(900).setRequired(true).setValue(a.questions.join("\n"))));
  await i.showModal(m);return true;
 }
 if(i.isModalSubmit()&&i.customId==="molly_engage_dash_apply_modal"){
  const a=d.application,questions=i.fields.getTextInputValue("questions").split("\n").map(x=>x.trim()).filter(Boolean).slice(0,5);
  if(!questions.length){await i.reply({content:"Agrega al menos una pregunta.",ephemeral:true});return true;}
  a.title=i.fields.getTextInputValue("title").trim();a.description=i.fields.getTextInputValue("description").trim()||"Responde con sinceridad.";a.questions=questions;a.enabled=true;save();
  await i.reply({content:"✅ Cuestionario actualizado desde el dashboard.",ephemeral:true});return true;
 }
 if(i.isButton()&&i.customId==="molly_engage_dash_apply_publish"){await publishApplication(i,d);return true;}
 if(i.isButton()&&i.customId==="molly_engage_dash_apply_review"){await showReview(i,d.application);return true;}
 if(i.isButton()&&i.customId==="molly_engage_dash_invites_edit"){
  const m=new ModalBuilder().setCustomId("molly_engage_dash_invites_modal").setTitle("Mensajes de invitaciones");
  m.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("join").setLabel("Mensaje de entrada").setStyle(TextInputStyle.Paragraph).setMaxLength(1500).setRequired(true).setValue(safe(d.invites.joinMessage,1500))),new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("leave").setLabel("Mensaje de salida").setStyle(TextInputStyle.Paragraph).setMaxLength(1500).setRequired(true).setValue(safe(d.invites.leaveMessage,1500))));
  await i.showModal(m);return true;
 }
 if(i.isModalSubmit()&&i.customId==="molly_engage_dash_invites_modal"){
  d.invites.joinMessage=i.fields.getTextInputValue("join");d.invites.leaveMessage=i.fields.getTextInputValue("leave");save();
  await i.reply({content:"✅ Mensajes de invitaciones guardados.",ephemeral:true});return true;
 }
 if(i.isButton()&&i.customId==="molly_engage_dash_invites_toggle"){
  d.invites.enabled=!d.invites.enabled;save();await i.reply({content:"Seguimiento de invitaciones "+(d.invites.enabled?"activado":"desactivado")+".",ephemeral:true});return true;
 }
 return false;
}
