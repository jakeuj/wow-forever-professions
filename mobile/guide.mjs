import { copyButton } from '../market/tools.mjs';

for (const article of document.querySelectorAll('.question-grid article')) {
  const question = article.querySelector('h3').textContent;
  article.querySelector('.copy-slot').append(copyButton('複製問法', question));
}
