const submenuItemSelector = '.menu1 > li.has-children';
const openSubmenuSelector = `${submenuItemSelector}.expanded`;
const disclosureSelector = ':scope > button.trigger';

function setExpanded(item, expanded) {
	const button = item.querySelector(disclosureSelector);
	const submenu = item.querySelector(':scope > .menu2');
	if (!expanded && submenu.contains(document.activeElement)) {
		button.focus({ preventScroll: true });
	}
	// The server can render an expanded submenu. Only interactive changes animate.
	item.classList.add('animate-submenu');
	item.classList.toggle('expanded', expanded);
	button.setAttribute('aria-expanded', expanded);
}

function closeOutside(target) {
	for (const item of document.querySelectorAll(openSubmenuSelector)) {
		if (!item.contains(target)) setExpanded(item, false);
	}
}

export function closeSubmenusOnHeaderHide(header) {
	const menuButton = header.querySelector('#menuButton');
	if (menuButton?.getClientRects().length) return;

	const focusedSubmenu = document.activeElement?.closest('.menu2');
	closeOutside(focusedSubmenu);
}

// Focus can keep an unpinned header visible. Dismiss when that protection ends.
document.addEventListener('focusout', (event) => {
	const header = event.target.closest('#header.headroom--unpinned');
	if (!header) return;
	requestAnimationFrame(() => {
		if (
			header.matches(
				'.headroom--unpinned:not(:has(:focus-visible, .menu2:focus-within))',
			)
		) {
			closeSubmenusOnHeaderHide(header);
		}
	});
});

function setMobileMenuExpanded(button, expanded) {
	if (!expanded) {
		button.focus({ preventScroll: true });
		closeOutside(button);
	}
	document.documentElement.classList.toggle('mobile-nav--active', expanded);
	button.setAttribute('aria-expanded', expanded);
}

// Delegate so replacing the navigation does not require rebinding listeners.
document.addEventListener(
	'click',
	(event) => {
		const { target } = event;
		if (!(target instanceof Element)) return;

		const menuButton = target.closest('#menuButton');
		if (menuButton) {
			const expanded = menuButton.getAttribute('aria-expanded') !== 'true';
			setMobileMenuExpanded(menuButton, expanded);
			document.getElementById('header').scrollIntoView();
			return;
		}

		closeOutside(target);
		const item = target.closest(submenuItemSelector);
		if (!item || event.defaultPrevented) return;

		const expanded = item.classList.contains('expanded');
		if (target.closest('button') === item.querySelector(disclosureSelector)) {
			setExpanded(item, !expanded);
			return;
		}

		// Only an ordinary pointer click on a parent link opens its submenu first.
		if (
			!expanded &&
			target.closest('a') === item.querySelector(':scope > a') &&
			event.detail > 0 &&
			event.button === 0 &&
			!event.altKey &&
			!event.ctrlKey &&
			!event.metaKey &&
			!event.shiftKey
		) {
			event.preventDefault();
			setExpanded(item, true);
		}
	},
	{ capture: true },
);

// Leaving the item or its submenu with the mouse closes it on desktop, unless keyboard focus is inside.
document.addEventListener('pointerout', (event) => {
	if (event.pointerType !== 'mouse') return;
	const item = event.target.closest(openSubmenuSelector);
	if (!item || item.contains(event.relatedTarget)) return;
	if (document.querySelector('#menuButton')?.getClientRects().length) return;
	if (!item.querySelector(':focus-visible')) setExpanded(item, false);
});

document.addEventListener('keydown', (event) => {
	if (event.defaultPrevented || !['Tab', 'Escape'].includes(event.key)) return;
	const item = event.target.closest(openSubmenuSelector);
	if (!item) {
		if (event.key !== 'Escape') return;
		const menuButton = document.querySelector('#menuButton');
		if (!menuButton?.getClientRects().length) {
			closeOutside(null);
			return;
		}
		if (menuButton.getAttribute('aria-expanded') !== 'true') return;

		event.preventDefault();
		setMobileMenuExpanded(menuButton, false);
		return;
	}

	if (event.key === 'Tab') {
		// Wait for native Tab navigation. Focus from a tap can arrive before the click;
		// collapsing on that focus change would move the next button out of the way.
		requestAnimationFrame(() => {
			if (!item.contains(document.activeElement)) setExpanded(item, false);
		});
		return;
	}

	event.preventDefault();
	item.querySelector(disclosureSelector).focus({ preventScroll: true });
	setExpanded(item, false);
});

// we need to prevent loading from cache if back-button is used, cos ios-safari would apply the fadeTo-effect to the destination not the original
window.onpageshow = (event) => {
	if (event.persisted) {
		window.location.reload();
	}
};
