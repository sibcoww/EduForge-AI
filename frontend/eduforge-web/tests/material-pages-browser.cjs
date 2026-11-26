// Run only against an isolated SmokeHost (never the user's PostgreSQL API).
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
(async()=>{
 const api=process.env.UI_TEST_API||'http://localhost:5090',base=process.env.UI_TEST_URL||'http://localhost:3000';
 assert(api==='http://localhost:5090','Use isolated SmokeHost on 5090');
 const out=path.resolve(process.env.UI_TEST_OUT||'.local/screenshots');fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
 const ctx=await browser.newContext({viewport:{width:1365,height:1000}});const errors=[];ctx.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
 let release;let first=true,failSave=true,generationRequests=0;const gate=new Promise(resolve=>release=resolve);
 await ctx.route('**/api/**',async route=>{const r=route.request(),u=new URL(r.url());
  if(u.pathname==='/api/ai/material/from-sources'){generationRequests++;if(first){first=false;await gate;return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({message:'Тестовый сбой генерации'})});}}
  if(u.pathname==='/api/materials'&&r.method()==='POST'&&failSave){failSave=false;return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({message:'Тестовый сбой сохранения готового материала'})});}
  const response=await route.fetch({url:api+u.pathname+u.search,headers:{...r.headers(),origin:'http://localhost:3000'}});await route.fulfill({response});
 });
 const email='material-tabs-'+Date.now()+'@example.test',password='Synthetic browser test password!';
 const registered=await ctx.request.post(api+'/api/auth/register',{headers:{Origin:'http://localhost:3000'},data:{email,password,name:'Проверка вкладок'}});assert(registered.ok());
 const catalogue=await ctx.newPage();catalogue.setDefaultTimeout(18000);
 try{
  await catalogue.goto(base);const created=ctx.waitForEvent('page');await catalogue.getByRole('link',{name:'Новый материал',exact:true}).click();const editor=await created;editor.setDefaultTimeout(18000);await editor.waitForURL('**/materials/new');
  assert.equal(await editor.locator('dialog.creation-dialog').count(),0);assert.equal(await editor.getByRole('textbox',{name:'Содержание материала',exact:true}).count(),0);
  await editor.getByLabel('Название / тема',{exact:true}).fill('Вкладки: условия и циклы');await editor.getByLabel('Предмет',{exact:true}).fill('Python');
  await editor.locator('summary').filter({hasText:'Использовать свой учебник или документ'}).click();
  await editor.getByLabel('Загрузить учебный источник').setInputFiles({name:'tab-lesson.txt',mimeType:'text/plain',buffer:Buffer.from('Цикл for перебирает элементы последовательности. range(3) задаёт числа 0, 1, 2.')});
  await editor.getByRole('button',{name:'Выбрать все фрагменты',exact:true}).click();await editor.getByRole('button',{name:'Добавить учебную цель',exact:true}).click();await editor.getByLabel('Цель 1',{exact:true}).fill('Объяснять цикл for');await editor.getByRole('button',{name:'Подтвердить цели',exact:true}).click();const generate=editor.getByRole('button',{name:'✦ Сгенерировать по выбранным источникам',exact:true});await generate.click();
  const blocker=editor.getByRole('dialog',{name:'Готовим материал',exact:true});await blocker.waitFor();assert(await blocker.evaluate(el=>el.matches(':modal')));
  assert(await editor.getByLabel('Название / тема',{exact:true}).isDisabled());assert.equal(await editor.locator('progress').getAttribute('value'),null);
  await editor.keyboard.press('Escape');assert(await blocker.isVisible());await editor.screenshot({path:path.join(out,'material-generating.png'),fullPage:true});release();
  await editor.getByText('Тестовый сбой генерации',{exact:true}).waitFor();await blocker.waitFor({state:'hidden'});assert.equal(await editor.getByLabel('Название / тема',{exact:true}).inputValue(),'Вкладки: условия и циклы');
  await generate.click();await editor.getByText('Тестовый сбой сохранения готового материала',{exact:true}).waitFor();await blocker.waitFor({state:'hidden'});
  const content=editor.getByRole('textbox',{name:'Содержание материала',exact:true});await content.waitFor();assert((await content.innerText()).includes('Цикл for'));assert.equal(generationRequests,2);
  await editor.getByRole('button',{name:'Сохранить материал',exact:true}).click();await editor.waitForURL(/\/materials\/[0-9a-f-]{36}$/);const materialUrl=editor.url();await editor.getByRole('textbox',{name:'Содержание материала',exact:true}).waitFor();
  await catalogue.evaluate(()=>window.dispatchEvent(new Event('focus')));const card=catalogue.getByRole('link').filter({hasText:'Вкладки: условия и циклы'});await card.waitFor();const pageCount=ctx.pages().length;await card.click();await catalogue.waitForURL(materialUrl);assert.equal(ctx.pages().length,pageCount);await catalogue.goto(base);const opened=ctx.waitForEvent('page');await catalogue.locator('article.material').filter({hasText:'Вкладки: условия и циклы'}).getByRole('link',{name:'Открыть в новой вкладке',exact:true}).click();const second=await opened;second.setDefaultTimeout(18000);await second.waitForURL(materialUrl);await second.getByLabel('Название / тема',{exact:true}).waitFor();assert.equal(await second.locator('dialog.creation-dialog').count(),0);
  await editor.getByLabel('Название / тема',{exact:true}).fill('Изменено в первой вкладке');await editor.getByRole('button',{name:'Сохранить материал',exact:true}).click();await editor.getByText('Материал сохранён',{exact:true}).first().waitFor();
  await second.getByLabel('Название / тема',{exact:true}).fill('Черновик во второй вкладке');await second.getByRole('button',{name:'Сохранить материал',exact:true}).click();await second.getByText('Материал изменился в другой вкладке. Обновите его перед сохранением. Ваш черновик не сохранён.',{exact:true}).waitFor();assert.equal(await second.getByLabel('Название / тема',{exact:true}).inputValue(),'Черновик во второй вкладке');
  await editor.setViewportSize({width:390,height:844});await editor.screenshot({path:path.join(out,'material-page-mobile.png'),fullPage:true});assert(!await editor.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1));
  assert.deepEqual(errors,[]);console.log('PASS: new tabs; setup to full editor; modal indeterminate progress; Escape blocked; failure unlock; generated text retained after save failure; retry without AI; stale tab conflict; mobile.');
 }finally{release();await ctx.unrouteAll({behavior:'ignoreErrors'});await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
