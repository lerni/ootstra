import Headroom from 'headroom.js';
import { closeSubmenusOnHeaderHide } from './nav';

const header = document.getElementById('header');
if (header) {
	const headroom = new Headroom(header, {
		offset: 140,
		onUnpin: () => closeSubmenusOnHeaderHide(header),
	});
	headroom.init();
}
