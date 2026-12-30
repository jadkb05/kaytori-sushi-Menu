/**
 * Ouverture de /carte : scripts en ligne. Toute l'animation est en CSS (intro.css) ; ils ne font que la décider,
 * la mesurer et la clore. Sans JavaScript, la classe n'est jamais posée : la page s'affiche directement.
 */

/**
 * <head>, avant le premier affichage : fond vert immédiat, aucun écran blanc intermédiaire.
 *
 * Le navigateur dit comment on arrive (Navigation Timing), sans rien mémoriser ni toucher à l'historique :
 * - nouvelle visite, contact NFC, actualisation : ouverture complète ;
 * - Retour ou Avancer, onglet que Chrome avait déchargé de la mémoire : .nfc-retour, carte affichée directement.
 * Retour avec BFCache : la page ressort telle quelle, ce script n'est pas relancé ; pagehide a clos l'ouverture en partant.
 *
 * `when` : dès que la page est visible (onglet ouvert en arrière-plan, préchargement).
 * Le délai de 4,5 s est un secours : quoi qu'il arrive ensuite, le contenu est rendu au client.
 */
export const INTRO_HEAD_SCRIPT =
  `(function(){try{var d=document,r=d.documentElement;if(matchMedia("(prefers-reduced-motion: reduce)").matches)return;` +
  `if(d.wasDiscarded||(performance.getEntriesByType("navigation")[0]||{}).type==="back_forward"){r.classList.add("nfc-retour");return}` +
  `var m=d.querySelector('meta[name="theme-color"]'),c=m.content;m.content="#002118";r.classList.add("nfc-intro");` +
  `var i=window.__intro={on:function(){return r.classList.contains("nfc-intro")},bar:function(){m.content=c},` +
  `end:function(){m.content=c;r.classList.remove("nfc-intro","nfc-intro-go");r.classList.add("nfc-intro-done")},` +
  `when:function(f){if(!d.hidden)return f();d.addEventListener("visibilitychange",function v(){if(!d.hidden){d.removeEventListener("visibilitychange",v);f()}})}};` +
  `addEventListener("pagehide",i.end);i.when(function(){setTimeout(i.end,4500)})}catch(e){}})()`;

/**
 * Juste après la page : mesure la place réelle du logo dans l'en-tête (principe FLIP), puis lance la séquence dès que
 * le logo est décodé, au plus tard après 500 ms. La fin se compte depuis la première image affichée :
 * sur un téléphone chargé, la séquence n'est jamais coupée. Toucher l'écran ou presser une touche passe directement à la transition.
 */
export const INTRO_START_SCRIPT =
  `(function(){var i=window.__intro,r=document.documentElement;if(!i)return;try{` +
  `var l=document.querySelector(".nfc-logo"),T=1200,D=2060,go=0,t,u;` +
  `var place=function(){var b=l.getBoundingClientRect(),W=r.clientWidth,H=innerHeight,x=W/2,y=H*.42;` +
  `var v={cx:x,cy:y,dx:x-60-b.left,dy:y-60-b.top,ex:b.left+b.width/2,ey:b.top+b.height/2,r0:Math.hypot(x,Math.max(y,H-y))+8};` +
  `for(var k in v)r.style.setProperty("--"+k,v[k].toFixed(2)+"px")};` +
  `var plan=function(d){clearTimeout(t);clearTimeout(u);u=setTimeout(i.bar,Math.max(0,T-d));t=setTimeout(i.end,D-d)};` +
  `var start=function(){if(!go&&i.on())try{place();go=performance.now();r.classList.add("nfc-intro-go");requestAnimationFrame(function(){if(go>0)plan(0)})}catch(e){i.end()}};` +
  `var skip=function(){start();if(i.on()&&performance.now()-go<T){go=-1e9;document.getAnimations().forEach(function(a){if(a.currentTime<T)a.currentTime=T});plan(T)}};` +
  `document.querySelector(".nfc-stage").addEventListener("pointerdown",skip);addEventListener("keydown",skip,{once:true});` +
  `i.when(function(){l.querySelector("img").decode().then(start,start);setTimeout(start,500)})}catch(e){i.end()}})()`;
