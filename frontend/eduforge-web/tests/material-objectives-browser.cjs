// Isolated SmokeHost only. No real provider calls.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
(async()=>{
 const api=process.env.UI_TEST_API||'http://localhost:5090',base=process.env.UI_TEST_URL||'http://localhost:3000';assert(api.endsWith(':5090'));
 const out=path.resolve(process.env.UI_TEST_OUT||'.local/screenshots');fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
 const ctx=await browser.newContext({viewport:{width:1365,height:1000}});const errors=[];ctx.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
 let failGoals=true,materialGoals=[],testRequirements='';
 await ctx.route('**/api/**',async route=>{const r=route.request(),u=new URL(r.url());
  if(u.pathname==='/api/ai/material/objectives'&&failGoals){failGoals=false;return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({message:'Тестовый сбой предложения целей'})});}
  if(u.pathname==='/api/ai/material/from-sources')materialGoals=r.postDataJSON().material.objectives;
  if(u.pathname==='/api/ai/test/controlled')testRequirements=r.postDataJSON().quiz.requirements;
  const response=await route.fetch({url:api+u.pathname+u.search,headers:{...r.headers(),origin:'http://localhost:3000'}});await route.fulfill({response});
 });
 const register=await ctx.request.post(api+'/api/auth/register',{headers:{Origin:'http://localhost:3000'},data:{email:'brief-flow-'+Date.now()+'@example.test',name:'Проверка целей',password:'Synthetic test password only!'}});assert(register.ok());
 const page=await ctx.newPage();page.setDefaultTimeout(18000);
 try{
  await page.goto(base+'/materials/new');
  await page.getByLabel('Название / тема',{exact:true}).fill('Условия и циклы');
  await page.getByLabel('Предмет',{exact:true}).fill('Python');
  const wishes=page.getByLabel('Добавить пожелание для AI',{exact:true});await wishes.fill('Дети 10–14 лет; занятие 80 минут');await wishes.press('Enter');
  await page.locator('summary').filter({hasText:'Использовать свой учебник или документ'}).click();
  await page.getByLabel('Загрузить учебный источник').setInputFiles({name:'goals-source.txt',mimeType:'text/plain',buffer:Buffer.from('Цикл for перебирает элементы последовательности. range(3) возвращает числа 0, 1, 2. Отступ обозначает тело цикла.')});
  await page.getByRole('button',{name:'Выбрать все фрагменты',exact:true}).click();
  const generate=page.getByRole('button',{name:'✦ Сгенерировать по выбранным источникам',exact:true});assert(await generate.isDisabled());
  await page.getByRole('button',{name:'Добавить учебную цель',exact:true}).click();await page.getByLabel('Цель 1',{exact:true}).fill('Ручная цель');
  await page.getByRole('button',{name:'Предложить учебные цели',exact:true}).click();await page.locator('dialog.action-dialog').getByRole('button',{name:'Предложить',exact:true}).click();await page.getByText('Тестовый сбой предложения целей',{exact:true}).waitFor();assert.equal(await page.getByLabel('Цель 1',{exact:true}).inputValue(),'Ручная цель');
  await page.getByRole('button',{name:'Предложить учебные цели',exact:true}).click();await page.locator('dialog.action-dialog').getByRole('button',{name:'Предложить',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('.objective-row input')?.value==='Объяснять работу цикла for');
  await page.getByLabel('Цель 1',{exact:true}).fill('Объяснять цикл for на простом примере');
  await page.getByRole('button',{name:'Подтвердить цели',exact:true}).click();assert(await generate.isEnabled());
  await wishes.fill('Больше практических примеров');await wishes.press('Enter');assert(await generate.isDisabled());await page.getByRole('button',{name:'Подтвердить цели',exact:true}).click();
  await page.screenshot({path:path.join(out,'brief-goals.png'),fullPage:true});
  await generate.click();await page.waitForURL(/\/materials\/[0-9a-f-]{36}$/);
  const id=new URL(page.url()).pathname.split('/').pop();const context=await(await ctx.request.get(api+'/api/materials/'+id+'/learning')).json();
  assert.equal(context.objectives.length,3);assert.equal(context.objectives[0].text,'Объяснять цикл for на простом примере');assert.equal(context.planNeedsReview,false);assert.deepEqual(materialGoals,context.objectives.map(o=>o.text));
  await page.getByText('Цели и пожелания',{exact:true}).click();await page.getByLabel('Цель 1',{exact:true}).waitFor();assert.equal(await page.getByLabel('Цель 1',{exact:true}).inputValue(),context.objectives[0].text);
  const tests=await ctx.newPage();tests.setDefaultTimeout(18000);await tests.goto(base+'/tests?materialId='+id);
  await tests.getByText('Используются цели материала — 3',{exact:true}).waitFor();assert.equal(await tests.getByLabel('Цель 1',{exact:true}).count(),0);assert.equal(await tests.getByRole('button',{name:'Подтвердить и сохранить цели',exact:true}).count(),0);
  await tests.locator('summary').filter({hasText:'Создать вопросы с AI'}).click();
  const testWishes=tests.getByLabel('Добавить пожелание для AI',{exact:true});await testWishes.fill('Короткие формулировки');await testWishes.press('Enter');
  await tests.getByRole('button',{name:'Сгенерировать вопросы',exact:true}).click();await tests.getByText('Вопрос 3',{exact:true}).waitFor();assert.equal(testRequirements,'Короткие формулировки');
  await tests.screenshot({path:path.join(out,'inherited-goals-test.png'),fullPage:true});
  await page.getByRole('textbox',{name:'Содержание материала',exact:true}).fill('Объяснение цикла for изменено преподавателем.');
  await page.getByRole('button',{name:'Сохранить материал',exact:true}).click();await page.getByText('Материал сохранён',{exact:true}).first().waitFor();
  const changed=await(await ctx.request.get(api+'/api/materials/'+id+'/learning')).json();assert.equal(changed.planNeedsReview,true);
  await tests.evaluate(()=>window.dispatchEvent(new Event('focus')));await tests.getByText('Перед контролируемой генерацией подтвердите цели в исходном материале. После возвращения сюда список обновится.',{exact:true}).waitFor();assert(await tests.getByRole('button',{name:'Сгенерировать вопросы',exact:true}).isDisabled());
  await tests.setViewportSize({width:390,height:844});await tests.screenshot({path:path.join(out,'inherited-goals-mobile.png'),fullPage:true});assert(!await tests.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1));
  assert.deepEqual(errors,[]);console.log('PASS: goals before lesson; failure preserves manual goals; teacher edit/confirmation; input change invalidates confirmation; lesson receives goals; saved shared plan; read-only inheritance in test; controlled questions; changed lesson requires goal review; mobile.');
 }finally{await ctx.unrouteAll({behavior:'ignoreErrors'});await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
