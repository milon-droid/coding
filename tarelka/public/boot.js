// Светлый или тёмный, с праздником или без — ещё до первой картинки. Отдельным файлом, потому что встроенные скрипты запрещены политикой безопасности.
try { var r = document.documentElement; r.dataset.theme = localStorage.getItem('theme') || 'auto'; if (localStorage.getItem('fest')) r.setAttribute('data-fest', ''); } catch (e) { /* покажем как в телефоне */ }
