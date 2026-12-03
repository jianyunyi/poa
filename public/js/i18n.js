(function () {
  const dict = {
    en: { banner: 'Fill in the name + address exactly as they appear on the bill. English bills use English names and addresses in Google Maps format.', nav_home: 'Home', nav_catalog: 'Catalog', nav_guide: 'Guide', region: 'Country / region', rail_note_t: 'Drafts, resume anytime', rail_note_b: 'Sign in to save edits and continue later.', catalog: 'Product center', catalog_sub: 'Pick a template, edit online, preview, then download the PDF.', currency: 'Currency', buy_tokens: 'Top up', empty: 'No templates matched', empty_sub: 'Try other keywords or clear the filters.', clear: 'Clear filters', all: 'All templates' },
    'zh-CN': { banner: '下单需填写所生成账单上的姓名+地址，英文账单填英文姓名地址，地址建议参考 Google Maps 格式填写。', nav_home: '首页', nav_catalog: '商品中心', nav_guide: '使用指南', region: '国家 / 地区', rail_note_t: '个人草稿，随时继续', rail_note_b: '登录后保存修改，下次打开模板即可接着编辑。', catalog: '商品中心', catalog_sub: '选择模板，在线修改，预览后下载 PDF。', currency: '币种', buy_tokens: '购买次数', empty: '没有找到匹配的模板', empty_sub: '试试其他关键词，或清除筛选条件。', clear: '清除筛选', all: '全部模板' },
    'zh-tw': { banner: '下單需填寫帳單上的姓名＋地址，英文帳單請填英文姓名地址。', nav_home: '首頁', nav_catalog: '商品中心', nav_guide: '使用指南', region: '國家 / 地區', rail_note_t: '個人草稿，隨時繼續', rail_note_b: '登入後儲存修改。', catalog: '商品中心', catalog_sub: '選擇模板，線上修改，預覽後下載 PDF。', currency: '幣種', buy_tokens: '購買次數', empty: '沒有符合的模板', empty_sub: '換個關鍵字或清除條件。', clear: '清除篩選', all: '全部模板' },
    de: { banner: 'Name und Adresse genau wie auf der Rechnung eintragen. Englische Rechnungen in englischer Schreibweise.', nav_home: 'Start', nav_catalog: 'Katalog', nav_guide: 'Anleitung', region: 'Land / Region', rail_note_t: 'Entwürfe, jederzeit fortsetzen', rail_note_b: 'Nach dem Login werden Änderungen gespeichert.', catalog: 'Produkte', catalog_sub: 'Vorlage wählen, online bearbeiten, PDF laden.', currency: 'Währung', buy_tokens: 'Aufladen', empty: 'Keine Vorlage gefunden', empty_sub: 'Andere Begriffe versuchen oder Filter löschen.', clear: 'Filter löschen', all: 'Alle Vorlagen' },
    ru: { banner: 'Указывайте имя и адрес точно как в счёте. Для английских счетов — латиницей.', nav_home: 'Главная', nav_catalog: 'Каталог', nav_guide: 'Инструкция', region: 'Страна / регион', rail_note_t: 'Черновики, продолжайте в любой момент', rail_note_b: 'После входа правки сохраняются.', catalog: 'Каталог', catalog_sub: 'Выберите шаблон, отредактируйте, скачайте PDF.', currency: 'Валюта', buy_tokens: 'Пополнить', empty: 'Ничего не найдено', empty_sub: 'Другой запрос или сброс фильтров.', clear: 'Сбросить фильтры', all: 'Все шаблоны' },
    ja: { banner: '請求書どおりに氏名・住所を入力してください。英語の請求書は英語表記で。', nav_home: 'ホーム', nav_catalog: 'カタログ', nav_guide: 'ガイド', region: '国 / 地域', rail_note_t: '下書きはいつでも再開', rail_note_b: 'ログインすると編集が保存されます。', catalog: '商品一覧', catalog_sub: 'テンプレートを選び、編集して PDF を出力。', currency: '通貨', buy_tokens: '回数購入', empty: '該当なし', empty_sub: '別のキーワードかフィルター解除。', clear: 'フィルター解除', all: 'すべて' },
    pt: { banner: 'Preencha nome e endereço como na fatura. Faturas em inglês, em inglês.', nav_home: 'Início', nav_catalog: 'Catálogo', nav_guide: 'Guia', region: 'País / região', rail_note_t: 'Rascunhos, continue depois', rail_note_b: 'Entre para salvar as edições.', catalog: 'Produtos', catalog_sub: 'Escolha um modelo, edite e baixe o PDF.', currency: 'Moeda', buy_tokens: 'Recarregar', empty: 'Nada encontrado', empty_sub: 'Outro termo ou limpar filtros.', clear: 'Limpar filtros', all: 'Todos' },
  };
  const q = new URLSearchParams(location.search);
  const lang = q.get('lang') || localStorage.getItem('poa_lang') || (navigator.language || 'zh-CN');
  const key = dict[lang] ? lang : (String(lang).startsWith('zh') ? 'zh-CN' : 'en');
  localStorage.setItem('poa_lang', key);
  document.documentElement.lang = key;
  window.LANG = key;
  window.T = k => dict[key][k] ?? dict['zh-CN'][k] ?? k;
  addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = window.T(el.dataset.i18n); });
    const sel = document.getElementById('lang'); if (sel) sel.value = key;
    sel?.addEventListener('change', () => { const u = new URL(location); u.searchParams.set('lang', sel.value); location.href = u; });
  });
})();