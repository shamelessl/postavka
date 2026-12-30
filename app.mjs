import { checkOrder, createView, filterItems, stages } from './order.mjs';

const $ = id => document.getElementById(id);
const filters = [...document.querySelectorAll('[data-filter]')];
const money = amount => (amount / 100).toLocaleString('ru-RU', {
  minimumFractionDigits: amount % 100 ? 2 : 0, maximumFractionDigits: 2,
}) + '\u00a0₽';
const pieces = count => count === 1 ? 'позиция' : count >= 2 && count <= 4 ? 'позиции' : 'позиций';

function element(tag, text, cls) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}

function renderPayer(payer) {
  $('company').textContent = payer.name;
  for (const [label, value] of Object.entries({
    'Покупатель': payer.name, 'ИНН': payer.inn, 'КПП': payer.kpp,
    'Адрес': payer.address, 'Почта': payer.email,
  })) $('fields').append(element('dt', label), element('dd', value));
  $('payer').disabled = false;
  $('payer').onclick = () => $('details').showModal();
  $('close').onclick = () => $('details').close();
  $('details').onclick = e => {
    if (e.target !== $('details')) return;
    const rect = $('details').getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom)
      $('details').close();
  };
}

// Шкала и список переключают один и тот же учебный пример.
function setupSteps(choose) {
  for (const [i, {id, name}] of stages.entries()) {
    const short = ['Принята', 'Подбор'][i] ?? name;
    $('scene').add(new Option((i + 1) + '. ' + short, id));
    const li = element('li');
    const button = element('button', null, 'chip');
    button.type = 'button';
    button.dataset.sourceRole = 'filter';
    button.title = 'Показать этап «' + name + '» в демо';
    button.setAttribute('aria-label', 'Показать этап ' + (i + 1) + '. ' + name);
    const marker = element('span', i + 1, 'marker');
    marker.setAttribute('aria-hidden', 'true');
    button.append(marker, element('span', name, 'long'), element('span', short, 'short'));
    button.onclick = () => {
      if ($('scene').value === id) return;
      $('scene').value = id;
      choose();
    };
    li.append(button);
    $('steps').append(li);
  }
}

function renderSteps(step) {
  // Меняем только содержимое маркера, чтобы не терять фокус кнопки.
  for (const [i, node] of Array.from($('steps').children).entries()) {
    node.className = i < step ? 'done' : i === step ? 'current' : 'future';
    if (i === step) node.setAttribute('aria-current', 'step');
    else node.removeAttribute('aria-current');
    node.querySelector('button').setAttribute('aria-pressed', String(i === step));
    const marker = node.querySelector('.marker');
    if (i < step) marker.innerHTML = '<svg class="icon"><use href="./icons.svg#check"/></svg>';
    else marker.textContent = i + 1;
  }
}

function renderSummary(view) {
  const { step, stage, total, matched, invoice, payment, items } = view;
  const missing = items.find(row => row.status === 'pending');
  const progress = `Подобрано ${matched} из ${items.length} позиций`;
  const descriptions = {
    received: ['Заявка принята', 'Сверим список и передадим его поставщикам. Пока от вас ничего не требуется.'],
    matching: [progress, 'Уточняем цены и сроки отгрузки. Когда подготовим предложение, вы сможете его проверить.'],
    offered: [progress, 'Сверьте товары и цены. Ничего подтверждать не нужно. Нажмите на шкалу, чтобы сменить этап демо.'],
    confirmed: [`Согласовано ${matched} из ${items.length} позиций`, 'Покупатель согласовал товары в счёте. Оплата пока не поступила. Срок отгрузки отсчитывается от оплаты.'],
  };
  [$('progress-title').textContent, $('instruction').textContent] = descriptions[stage];
  renderSteps(step);
  $('payment').hidden = !payment;
  $('payment').textContent = payment === 'unpaid' ? 'Не оплачен' : payment === 'paid' ? 'Оплачен' : '';
  $('doc-title').textContent = invoice ? 'Счёт ' + invoice.number : 'Счёт не выставлен';
  $('total').textContent = total === null ? 'Цен пока нет' : money(total);
  const cost = $('cost-hint');
  if (invoice) {
    cost.textContent = `За ${matched} ${pieces(matched)}.`;
    if (missing) {
      const item = element('button', missing.clientName, 'chip missing');
      item.type = 'button';
      item.dataset.sourceRole = 'filter';
      item.title = 'Показать в списке товаров';
      item.setAttribute('aria-controls', 'lines');
      cost.append(' ', item, stage === 'confirmed'
        ? ' согласуем отдельно. В счёт он не входит.'
        : ' ещё без цены. Согласуем отдельно. Итог заявки может измениться.');
    }
  } else {
    cost.textContent = matched ? 'Сумма за подобранные товары. Счёт появится вместе с предложением.' : 'Сначала подберём товары. Здесь появятся сумма и ссылка на счёт.';
  }
  $('download').hidden = $('notice').hidden = !invoice;
  if (invoice) {
    $('download').href = './' + invoice.filename;
    $('download').download = invoice.number + '.pdf';
  }
  for (const b of filters) {
    const count = { all: items.length, matched, pending: items.length - matched }[b.dataset.filter];
    b.querySelector('span').textContent = count;
  }
}

function makeLine(item, stage) {
  const row = element('tr');
  const pending = item.status === 'pending';
  const client = element('th');
  client.scope = 'row';
  client.append(element('span', '№ ' + item.id, 'index'), element('span', item.clientName, 'requested'));
  const proposal = element('td', '', 'proposed');
  const qty = element('td', item.quantity + '\u00a0' + item.unit, 'qty');
  qty.dataset.label = 'Количество';
  row.append(client, proposal, qty);
  if (pending) {
    row.className = 'pending';
    proposal.append(element('span', stage === 'received' ? 'Ожидает подбора' : 'В подборе', 'pending-mark'));
    const note = stage === 'confirmed' || stage === 'offered' ? 'В этот счёт не входит. Даты ответа пока нет. Цену и срок отгрузки согласуем отдельно.' : 'Цена и срок пока неизвестны';
    const message = element('td', note, 'waiting');
    message.colSpan = 3;
    row.append(message);
  } else {
    proposal.append(element('span', item.supplierName), element('small', item.supplierSku));
    const price = element('td', money(item.unitPriceKopecks), 'rate');
    const sum = element('td', money(item.lineTotalKopecks), 'sum');
    const shipping = element('td', item.shippingEta?.replace(' после оплаты','').replace(/(\d)-(\d)/, '$1–$2') || 'Уточняется', 'shipping');
    price.dataset.label = 'За единицу';
    sum.dataset.label = 'Сумма';
    shipping.dataset.label = 'Отгрузка после оплаты';
    row.append(price, sum, shipping);
  }
  return row;
}

function showOrder(order) {
  let view, filter = 'all';
  function renderItems() {
    const rows = filterItems(view.items, filter, $('query').value);
    $('found').textContent = `Показано ${rows.length} из ${view.items.length}`;
    $('lines').replaceChildren(...rows.map(item => makeLine(item, view.stage)));
    $('empty').hidden = rows.length > 0;
    $('lines').closest('table').hidden = !rows.length;
    const isPartial = rows.length !== view.items.length;
    const title = view.invoice ? 'Всего по счёту' : 'Сумма известных цен';
    const footer = $('footer');
    footer.replaceChildren(
      element('span', isPartial ? 'Фильтры не меняют итог заявки' : `${title} · ${view.matched} ${pieces(view.matched)}`),
      element('strong', view.total === null ? '' : money(view.total)),
    );
    footer.hidden = view.total === null;
  }
  function selectFilter(name) {
    filter = name;
    for (const button of filters) {
      const current = name === button.dataset.filter;
      button.setAttribute('aria-pressed', String(current));
      button.classList.toggle('is-active', current);
    }
    renderItems();
  }
  function switchStage() {
    view = createView(order, $('scene').value);
    renderSummary(view);
    $('query').value = '';
    selectFilter('all');
  }
  $('number').textContent = '№' + order.number;
  document.title = 'Заявка №' + order.number + ' · Поставка';
  renderPayer(order.payer);
  setupSteps(switchStage);
  $('cost-hint').onclick = e => {
    if (!e.target.closest('.missing')) return;
    $('query').value = '';
    selectFilter('pending');
    document.querySelector('[data-filter="pending"]').focus({ preventScroll: true });
    document.querySelector('.items').scrollIntoView({ block: 'start' });
  };
  $('scene').value = 'offered';
  $('scene').disabled = false;
  $('scene').onchange = switchStage;
  for (const b of filters) b.onclick = () => selectFilter(b.dataset.filter);
  $('query').oninput = renderItems;
  $('reset').onclick = () => {
    $('query').value = '';
    selectFilter('all');
    $('query').focus();
  };
  switchStage();
  $('order').hidden = false;
}

try {
  const res = await fetch('./order.json');
  if (!res.ok) throw new Error('Empty response');
  const order = await res.json();
  checkOrder(order);
  showOrder(order);
} catch {
  $('error').hidden = false;
  if (location.protocol === 'file:') $('error').textContent = 'Запустите локальный сервер по инструкции в README и откройте ссылку из терминала.';
}
