// The samples live only for this visit. They never send text to the app or a service.
document.addEventListener('DOMContentLoaded', function () {
  'use strict';

  const get = id => document.getElementById(id);
  const studio = get('gallery');
  const lines = {
    familiar: {
      warm: ['等你呀。上回你念到一半就睡着了，我还惦记着结局呢。', '那本书还在窗边，今晚接着读吗？',
        '好。窗边那盏灯，我给你留着。书先别收，刚才读到哪儿了？', '好，靠过来一点。听，故事里也在下雨。'],
      playful: ['有人说读完最后一页就睡。猜猜那个人还差几页？', '抓到你了，今晚轮到谁念书？',
        '你去泡茶，我来找书。先说好呀，今晚可别又把我读困了。', '成交。不过你得负责给雨声配音。'],
      quiet: ['嗯。留了一盏灯，还是你常坐的地方。', '灯还亮着。书也在。',
        '嗯，我在。你慢慢泡，等雨声轻些，我们接着读。', '好。把杯子放稳，我慢慢念。']
    },
    new: {
      warm: ['刚打算关店。外面还在下雨，要不要进来坐一会儿？', '书店还开着，要进来躲躲雨吗？',
        '好啊。窗边有张空椅子。你手里那本书，读到哪儿了？', '当然。下雨天，我也喜欢把书念出声。'],
      playful: ['没呢，正和一只不肯回家的猫商量打烊。你也睡不着？', '雨这么大，来书店躲一躲？',
        '当然。今天最后一位客人，有权挑全店最舒服的椅子。你在看什么书？', '那你可挑对人了，我最会念下雨这一段。'],
      quiet: ['还没。书店十点关门，你可以再坐一会儿。', '还有个靠窗的座位。',
        '可以。我坐这边就好。你读的那本书，叫什么名字？', '嗯。湖边那一页，我找到了。']
    }
  };

  function tune() {
    const bond = studio.querySelector('[name="bond"]:checked').value;
    const tone = studio.querySelector('[name="tone"]:checked').value;
    const values = lines[bond][tone];
    ['sample-line','greeting','answer','next-answer'].forEach((id,i) => {
      get(id).textContent = values[i];
    });
    studio.dataset.tone = tone;
    studio.dispatchEvent(new Event('attune'));
  }

  studio.addEventListener('change', tune);
  tune();
  const chat = get('tab-chat');
  studio.querySelector('[data-chat]').addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.button) return;
    chat.click();
    const advance = get('panel-chat').querySelector('[data-scene-toggle]');
    if (advance.getAttribute('aria-expanded') === 'true') advance.click();
  });
  get('quick-call').addEventListener('click', () => {
    get('tab-voice').click();
    get('tab-voice').focus({preventScroll:true});
  });
  const captions = get('panel-voice').querySelector('[data-scene-toggle]');
  const size = get('caption-size');
  captions.addEventListener('click', () => {
    size.hidden = captions.getAttribute('aria-expanded') !== 'true';
  });
  size.addEventListener('click', () => {
    const enlarged = size.getAttribute('aria-pressed') !== 'true';
    size.setAttribute('aria-pressed',String(enlarged));
    get('voice-caption').classList.toggle('enlarged',enlarged);
  });

  // Keep the conversation source immutable even when its summary is corrected.
  const line = get('memory-line');
  const editor = get('correction');
  const input = get('memory-input');
  const edit = get('edit-memory');
  const actions = edit.parentElement;
  edit.hidden = false;
  function editing(open) {
    actions.hidden = line.hidden = open;
    editor.hidden = !open;
    if (open) {
      input.value = line.textContent;
      input.setCustomValidity('');
      input.focus({preventScroll:true});
    } else edit.focus({preventScroll:true});
  }
  edit.addEventListener('click', () => editing(true));
  input.addEventListener('input', () => input.setCustomValidity(''));
  editor.addEventListener('submit', event => {
    event.preventDefault();
    const value = input.value.trim();
    if (!value) {
      input.setCustomValidity('记忆内容不能为空');
      input.reportValidity();
      return;
    }
    line.textContent = value;
    editing(false);
  });
  get('discard').addEventListener('click', () => editing(false));
  editor.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !event.isComposing) editing(false);
  });

  const planner = document.querySelector('.planner');
  const tasks = Array.from(planner.querySelectorAll('input[type="checkbox"]'));
  function progress() {
    const pending = tasks.filter(task => !task.checked);
    get('progress-label').textContent = '今日完成 ' + (tasks.length-pending.length) + ' / ' + tasks.length;
    planner.style.setProperty('--done',(1-pending.length/tasks.length)*100+'%');
    get('task-list').textContent = pending.length
      ? '今天 · ' + pending.map(task => task.labels[0].lastChild.textContent).join('，') + '。'
      : '今天的待办都完成了。';
  }
  planner.addEventListener('change',progress);
  progress();
  const add = get('add-task');
  add.parentElement.hidden = false;
  add.addEventListener('click', () => {
    const accepted = get('tomorrow').hidden;
    get('tomorrow').hidden = !accepted;
    get('draft-state').textContent = accepted ? '已加入' : '待确认';
    add.textContent = accepted ? '撤销' : '加入待办';
    add.setAttribute('aria-pressed', String(accepted));
    if (accepted) get('world-todo').open = true;
  });
  get('audience').parentElement.hidden = false;
}, {once:true});
