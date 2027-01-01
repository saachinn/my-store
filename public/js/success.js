import { $ } from './common.js';
$('#order-id').textContent = new URLSearchParams(location.search).get('order') || '';
