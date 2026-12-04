/* Molly Design System — shared navigation and motion */
(()=>{"use strict";
if(window.__mollyDesignLoaded)return;window.__mollyDesignLoaded=true;
const $=(tag,attrs={},text)=>{const el=document.createElement(tag);for(const [k,v] of Object.entries(attrs)){if(k==="class")el.className=v;else if(k==="dataset")Object.assign(el.dataset,v);else el.setAttribute(k,v);}if(text!==undefined)el.textContent=text;return el;};
const path=location.pathname.replace(/\/$/,"")||"/";
const progress=$("div",{class:"molly-progress","aria-hidden":"true"});progress.append($("span"));document.body.prepend(progress);
function scroll(){const max=document.documentElement.scrollHeight-innerHeight;progress.firstElementChild.style.width=(max>0?scrollY/max*100:0)+"%";top.classList.toggle("visible",scrollY>420);}
addEventListener("scroll",scroll,{passive:true});scroll();
const revealTargets=[...document.querySelectorAll("main>section,main>article>section,main>article>h2,.panel,.card,.feature,.question,.post,.composer,.section,.server-card,.guild-card,.tool-card")].filter(el=>!el.closest("[hidden],dialog"));
const reduce=matchMedia("(prefers-reduced-motion: reduce)").matches;
if(!reduce&&"IntersectionObserver"in window){const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){entry.target.classList.add("molly-visible");observer.unobserve(entry.target);}}),{threshold:.08,rootMargin:"0px 0px -35px 0px"});revealTargets.forEach((el,i)=>{el.classList.add("molly-reveal");el.style.setProperty("--molly-delay",Math.min(i%5,4)*65+"ms");observer.observe(el);});}
else revealTargets.forEach(el=>el.classList.add("molly-visible"));
if(path==="/terms"||path==="/privacy"){
 const article=document.querySelector("main article")||document.querySelector("main");
 if(article){const headings=[...article.querySelectorAll("h2")];if(headings.length){const toc=$("details",{class:"molly-doc-toc"});toc.append($("summary",{},"☷ En esta página"));const list=$("ul");headings.forEach((heading,i)=>{if(!heading.id)heading.id="molly-section-"+(i+1);const li=$("li");li.append($("a",{href:"#"+heading.id},heading.textContent.trim()));list.append(li);});toc.append(list);article.prepend(toc);}}
}
document.documentElement.classList.add("molly-design-ready");
})();