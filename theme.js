const preference='kk-theme';
const root=document.documentElement;
const toggle=document.getElementById('theme-toggle');
function setTheme(theme){
 root.dataset.theme=theme;
 if(toggle){
  toggle.textContent=theme==='light'?'☾ Мрачная тема':'☀ Светлая тема';
  toggle.setAttribute('aria-label',theme==='light'?'Включить мрачную тему':'Включить светлую тему');
 }
}
setTheme(localStorage.getItem(preference)==='light'?'light':'dark');
toggle?.addEventListener('click',()=>{
 const next=root.dataset.theme==='light'?'dark':'light';
 localStorage.setItem(preference,next);setTheme(next);
});
