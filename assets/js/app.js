/**
 * SwiftWebDev Dashboard app shell behaviour. No build step; exposes one global: window.swiftdash.
 */
( function () {
	'use strict';

	const { __, sprintf } = wp.i18n;
	const apiFetch = wp.apiFetch;
	const data = window.swiftdashData || {};
	const app = document.querySelector( '.sd-app' );
	if ( ! app ) {
		return;
	}

	let prefs = Object.assign( { hidden: [], upgrade_snooze: 0, review_snooze: 0, welcomed: false, recent: [], pro_tips_hidden: false }, data.prefs );

	/* ---------- Helpers ---------- */

	const iconUrl = ( () => {
		const use = app.querySelector( 'svg.sd-icon use' );
		return use ? use.getAttribute( 'href' ).split( '#' )[ 0 ] : '';
	} )();

	function icon( name ) {
		return '<svg class="sd-icon" aria-hidden="true" focusable="false"><use href="' + iconUrl + '#sd-i-' + name + '"></use></svg>';
	}

	function escapeHtml( text ) {
		const div = document.createElement( 'div' );
		div.textContent = text;
		return div.innerHTML;
	}

	// Extra fetch options, e.g. { keepalive: true } when the page is about to unload.
	function savePrefs( changes, extra ) {
		prefs = Object.assign( {}, prefs, changes );
		return apiFetch( Object.assign( {
			path: '/wp/v2/users/me',
			method: 'POST',
			data: { meta: { swiftdash_prefs: prefs } },
		}, extra ) );
	}

	/* ---------- Toasts (top right, auto-dismiss) ---------- */

	const toastBox = app.querySelector( '.sd-toasts' );
	const toastIcons = { success: 'check-circle', error: 'warning-circle', info: 'info' };

	function toast( message, type = 'info' ) {
		const el = document.createElement( 'div' );
		el.className = 'sd-toast sd-toast--' + type;
		el.setAttribute( 'role', 'error' === type ? 'alert' : 'status' );
		el.innerHTML =
			icon( toastIcons[ type ] || 'info' ) +
			'<p class="sd-toast__text">' + escapeHtml( message ) + '</p>' +
			'<button type="button" class="sd-icon-btn" aria-label="' + escapeHtml( __( 'Dismiss', 'swiftwebdev-dashboard-analytics' ) ) + '">' + icon( 'x' ) + '</button>';
		el.querySelector( 'button' ).addEventListener( 'click', () => el.remove() );
		// Keep the stack clear of the header and of the page title buttons (Export, Add ...) while they are on screen.
		const bar = app.querySelector( '.sd-header' );
		const head = app.querySelector( '.sd-page-head' );
		const clear = head ? head.getBoundingClientRect().bottom : 0;
		toastBox.style.top = bar && clear > bar.getBoundingClientRect().bottom ? Math.round( clear + 8 ) + 'px' : '';
		toastBox.appendChild( el );
		if ( 'error' !== type ) {
			setTimeout( () => el.remove(), 4500 );
		}
	}

	/* ---------- Confirmation dialog ---------- */

	const confirmDialog = document.getElementById( 'sd-confirm' );

	function confirm( { title, message, confirmLabel, danger = false } ) {
		return new Promise( ( resolve ) => {
			confirmDialog.querySelector( '#sd-confirm-title' ).textContent = title;
			confirmDialog.querySelector( '#sd-confirm-text' ).textContent = message;
			const ok = confirmDialog.querySelector( '[data-sd-confirm-ok]' );
			ok.textContent = confirmLabel || __( 'Confirm', 'swiftwebdev-dashboard-analytics' );
			ok.className = 'sd-btn ' + ( danger ? 'sd-btn--danger' : 'sd-btn--primary' );
			confirmDialog.returnValue = '';
			confirmDialog.addEventListener( 'close', () => resolve( 'confirm' === confirmDialog.returnValue ), { once: true } );
			confirmDialog.showModal();
		} );
	}

	/* ---------- Dropdowns ---------- */

	function closeDropdowns( except ) {
		app.querySelectorAll( '[data-sd-dropdown][aria-expanded="true"]' ).forEach( ( btn ) => {
			if ( btn !== except ) {
				btn.setAttribute( 'aria-expanded', 'false' );
				document.getElementById( btn.getAttribute( 'aria-controls' ) ).hidden = true;
			}
		} );
	}

	app.querySelectorAll( '[data-sd-dropdown]' ).forEach( ( btn ) => {
		btn.addEventListener( 'click', ( e ) => {
			e.stopPropagation();
			const open = 'true' !== btn.getAttribute( 'aria-expanded' );
			closeDropdowns( btn );
			btn.setAttribute( 'aria-expanded', String( open ) );
			const menu = document.getElementById( btn.getAttribute( 'aria-controls' ) );
			menu.hidden = ! open;
			if ( open ) {
				const first = menu.querySelector( 'a, button' );
				if ( first ) {
					first.focus();
				}
			}
		} );
	} );

	document.addEventListener( 'click', ( e ) => {
		if ( ! e.target.closest( '.sd-menu' ) ) {
			closeDropdowns();
		}
	} );

	document.addEventListener( 'keydown', ( e ) => {
		if ( 'Escape' !== e.key ) {
			return;
		}
		const openBtn = app.querySelector( '[data-sd-dropdown][aria-expanded="true"]' );
		if ( openBtn ) {
			closeDropdowns();
			openBtn.focus();
		}
	} );

	/* ---------- Modals ---------- */

	app.querySelectorAll( '[data-sd-modal-open]' ).forEach( ( btn ) => {
		btn.addEventListener( 'click', () => document.getElementById( btn.dataset.sdModalOpen ).showModal() );
	} );

	/* ---------- Customize panel (widget visibility, saved per user) ---------- */

	const customize = app.querySelector( '[data-sd-customize]' );
	if ( customize ) {
		const dialog = customize.closest( 'dialog' );
		const boxes = () => customize.querySelectorAll( 'input[type="checkbox"]' );

		dialog.addEventListener( 'close', () => {
			if ( 'save' !== dialog.returnValue ) {
				boxes().forEach( ( box ) => ( box.checked = ! prefs.hidden.includes( box.value ) ) );
				return;
			}
			const onScreen = Array.from( boxes() ).map( ( box ) => box.value );
			const hidden = prefs.hidden.filter( ( id ) => ! onScreen.includes( id ) );
			boxes().forEach( ( box ) => {
				if ( ! box.checked ) {
					hidden.push( box.value );
				}
				const card = app.querySelector( '[data-sd-widget="' + box.value + '"]' );
				if ( card ) {
					card.hidden = ! box.checked;
				}
			} );
			savePrefs( { hidden } )
				.then( () => toast( __( 'Dashboard updated.', 'swiftwebdev-dashboard-analytics' ), 'success' ) )
				.catch( () => toast( __( 'Could not save your dashboard layout. Please try again.', 'swiftwebdev-dashboard-analytics' ), 'error' ) );
		} );

		customize.querySelector( '[data-sd-customize-reset]' ).addEventListener( 'click', () => {
			boxes().forEach( ( box ) => ( box.checked = true ) );
		} );
	}

	/* ---------- Period picker: reload with the chosen period ---------- */

	document.querySelectorAll( '[data-sd-range-form]' ).forEach( ( form ) => {
		form.addEventListener( 'change', () => form.submit() );
	} );

	/* ---------- Add-on notice: hide for 30 days ---------- */
	document.querySelectorAll( '[data-sd-dismiss-upgrade]' ).forEach( ( btn ) => {
		btn.addEventListener( 'click', () => {
			document.querySelectorAll( '[data-sd-upgrade]' ).forEach( ( el ) => el.remove() );
			savePrefs( { upgrade_snooze: Math.floor( Date.now() / 1000 ) + 30 * 86400 } ).catch( () => {} );
		} );
	} );

	/* ---------- PRO tips on the AI cards: hide all of them for this user ---------- */
	document.querySelectorAll( '[data-sd-hide-pro-tips]' ).forEach( ( btn ) => {
		btn.addEventListener( 'click', () => {
			document.querySelectorAll( '[data-sd-pro-tip]' ).forEach( ( el ) => el.remove() );
			savePrefs( { pro_tips_hidden: true } ).catch( () => {} );
		} );
	} );

	/* ---------- Review request: leave a review / already did = for good, maybe later = 30 days ---------- */
	document.querySelectorAll( '[data-sd-review-done], [data-sd-review-later]' ).forEach( ( el ) => {
		el.addEventListener( 'click', () => {
			const now = Math.floor( Date.now() / 1000 );
			document.querySelectorAll( '[data-sd-review]' ).forEach( ( card ) => card.remove() );
			savePrefs( { review_snooze: el.hasAttribute( 'data-sd-review-later' ) ? now + 30 * 86400 : 2147483647 } ).catch( () => {} );
		} );
	} );

	/* ---------- Sortable tables + client pagination ---------- */

	app.querySelectorAll( 'table[data-sd-table]' ).forEach( ( table ) => {
		const tbody = table.tBodies[ 0 ];
		const pageSize = parseInt( table.dataset.sdPageSize || '0', 10 );
		const pager = pageSize ? table.closest( '.sd-card__body, .sd-table-block' ).querySelector( '.sd-pagination' ) : null;
		let page = 1;

		function paginate() {
			if ( ! pager ) {
				return;
			}
			const rows = Array.from( tbody.rows );
			const pages = Math.max( 1, Math.ceil( rows.length / pageSize ) );
			page = Math.min( page, pages );
			rows.forEach( ( row, i ) => ( row.hidden = i < ( page - 1 ) * pageSize || i >= page * pageSize ) );
			pager.querySelector( '[data-sd-page-status]' ).textContent = sprintf(
				/* translators: 1: current page, 2: total pages. */
				__( 'Page %1$d of %2$d', 'swiftwebdev-dashboard-analytics' ),
				page,
				pages
			);
			pager.querySelector( '[data-sd-page="prev"]' ).disabled = page <= 1;
			pager.querySelector( '[data-sd-page="next"]' ).disabled = page >= pages;
		}

		if ( pager ) {
			pager.querySelector( '[data-sd-page="prev"]' ).addEventListener( 'click', () => {
				page--;
				paginate();
			} );
			pager.querySelector( '[data-sd-page="next"]' ).addEventListener( 'click', () => {
				page++;
				paginate();
			} );
		}

		table.querySelectorAll( 'th .sd-sort' ).forEach( ( btn ) => {
			btn.addEventListener( 'click', () => {
				const th = btn.closest( 'th' );
				const index = Array.from( th.parentNode.children ).indexOf( th );
				const dir = 'ascending' === th.getAttribute( 'aria-sort' ) ? 'descending' : 'ascending';
				table.querySelectorAll( 'th[aria-sort]' ).forEach( ( other ) => other.setAttribute( 'aria-sort', 'none' ) );
				th.setAttribute( 'aria-sort', dir );
				const value = ( row ) => {
					const cell = row.cells[ index ];
					return cell.dataset.sort !== undefined ? parseFloat( cell.dataset.sort ) : cell.textContent.trim().toLowerCase();
				};
				const rows = Array.from( tbody.rows ).sort( ( a, b ) => {
					const x = value( a );
					const y = value( b );
					const cmp = 'number' === typeof x ? x - y : String( x ).localeCompare( String( y ) );
					return 'ascending' === dir ? cmp : -cmp;
				} );
				rows.forEach( ( row ) => tbody.appendChild( row ) );
				page = 1;
				paginate();
			} );
		} );

		paginate();
	} );

	/* ---------- Header search: shared with the toolbar (search.js) ---------- */

	const search = app.querySelector( '[data-sd-search]' );
	if ( search && window.swiftdashSearch ) {
		window.swiftdashSearch(
			{
				root: search,
				input: search.querySelector( 'input' ),
				panel: search.querySelector( '.sd-search__panel' ),
				list: search.querySelector( '[role="listbox"]' ),
				status: search.querySelector( '[data-sd-search-status]' ),
			},
			{
				commands: data.commands || [],
				adminUrl: data.adminUrl,
				iconUrl,
				userId: data.userId || 0,
				getRecent: () => prefs.recent || [],
				saveRecent: ( recent, extra ) => savePrefs( { recent }, extra ),
			}
		);
	}

	/* ---------- User avatar: a photo that fails to load is hidden so the letter shows ---------- */

	const photo = app.querySelector( '.sd-user__photo' );
	if ( photo ) {
		const hidePhoto = () => ( photo.hidden = true );
		if ( photo.complete && ! photo.naturalWidth ) {
			hidePhoto();
		} else {
			photo.addEventListener( 'error', hidePhoto );
		}
	}

	/* ---------- Settings form: Save disabled until changed, saved via core /wp/v2/settings ---------- */

	const form = app.querySelector( '[data-sd-settings-form]' );
	if ( form ) {
		const submit = form.querySelector( '[type="submit"]' );
		const error = form.querySelector( '.sd-form__error' );
		const read = () => {
			const values = {};
			form.querySelectorAll( '[name]' ).forEach( ( el ) => {
				values[ el.name ] = 'checkbox' === el.type ? el.checked : el.value.trim();
			} );
			return values;
		};
		let saved = JSON.stringify( read() );

		const markDirty = () => {
			submit.disabled = JSON.stringify( read() ) === saved;
		};
		form.addEventListener( 'change', markDirty );
		form.addEventListener( 'input', markDirty );

		// Menu logo: media library chooser with core's square crop step; the attachment id goes into a
		// hidden field. While "Use the site icon" is on, the chooser is disabled and the preview shows the icon.
		const logo = form.querySelector( '[data-sd-logo]' );
		const useIcon = form.querySelector( '[name="brand_use_site_icon"]' );
		if ( logo && useIcon ) {
			const field = logo.querySelector( 'input[name="brand_logo"]' );
			const preview = logo.querySelector( '.sd-logo-field__preview' );
			const choose = logo.querySelector( '[data-sd-logo-choose]' );
			const LOGO_SIZE = 256; // Saved crop size: sharp at the 28px menu size on high-density screens.
			const sync = () => {
				logo.classList.toggle( 'is-disabled', useIcon.checked );
				choose.disabled = useIcon.checked;
				preview.src = useIcon.checked || ! logo.dataset.logo ? logo.dataset.default : logo.dataset.logo;
			};
			const setLogo = ( img ) => {
				const sizes = img.sizes || {};
				logo.dataset.logo = ( sizes.thumbnail || sizes.full || img ).url;
				field.value = String( img.id );
				sync();
				field.dispatchEvent( new Event( 'input', { bubbles: true } ) );
			};
			// Largest centered square, like core's site icon crop.
			const squareSelection = ( attachment ) => {
				const w = attachment.get( 'width' );
				const h = attachment.get( 'height' );
				const side = Math.min( w, h );
				const min = Math.min( 64, side );
				return {
					aspectRatio: '1:1',
					handles: true,
					keys: true,
					instance: true,
					persistent: true,
					imageWidth: w,
					imageHeight: h,
					minWidth: min,
					minHeight: min,
					x1: ( w - side ) / 2,
					y1: ( h - side ) / 2,
					x2: ( w + side ) / 2,
					y2: ( h + side ) / 2,
				};
			};
			useIcon.addEventListener( 'change', sync );
			choose.addEventListener( 'click', () => {
				// wp.media loads after this file, so look it up on click. A fresh frame each time, as core does.
				const media = wp.media;
				if ( ! media ) {
					return;
				}
				const Cropper = media.controller.Cropper.extend( {
					// Core crop-image AJAX; a custom context keeps the result an ordinary image in the library.
					doCrop: ( attachment ) => {
						const crop = attachment.get( 'cropDetails' );
						crop.dst_width = crop.dst_height = Math.min( LOGO_SIZE, crop.width );
						return wp.ajax.post( 'crop-image', {
							nonce: attachment.get( 'nonces' ).edit,
							id: attachment.get( 'id' ),
							context: 'swiftdash-logo',
							cropDetails: crop,
						} );
					},
				} );
				const frame = media( {
					button: { text: __( 'Use this image', 'swiftwebdev-dashboard-analytics' ), close: false },
					states: [
						new media.controller.Library( {
							title: __( 'Choose a menu logo', 'swiftwebdev-dashboard-analytics' ),
							library: media.query( { type: 'image' } ),
							date: false,
							suggestedWidth: LOGO_SIZE,
							suggestedHeight: LOGO_SIZE,
						} ),
						new Cropper( { imgSelectOptions: squareSelection } ),
					],
				} );
				frame.on( 'select', () => {
					const img = frame.state().get( 'selection' ).first();
					const w = img.get( 'width' );
					// Square images (and SVGs, which have no pixel size) skip the crop step.
					if ( ! w || w === img.get( 'height' ) ) {
						setLogo( img.toJSON() );
						frame.close();
					} else {
						frame.setState( 'cropper' );
					}
				} );
				frame.on( 'cropped', setLogo );
				frame.open();
			} );
		}

		// Report address: empty (site admin email) or a valid email. The error shows in red under the field.
		const email = form.querySelector( '[name="report_email"]' );
		const emailError = form.querySelector( '#sd-report-email-error' );
		const emailOk = () => {
			const ok = ! email || ! email.value.trim() || email.checkValidity();
			if ( email ) {
				email.setAttribute( 'aria-invalid', ok ? 'false' : 'true' );
				emailError.textContent = ok ? '' : __( 'Enter a valid email address for the weekly report, or leave it empty.', 'swiftwebdev-dashboard-analytics' );
				emailError.hidden = ok;
			}
			return ok;
		};
		if ( email ) {
			email.addEventListener( 'input', () => 'true' === email.getAttribute( 'aria-invalid' ) && emailOk() );
		}

		const test = form.querySelector( '[data-sd-report-test]' );
		if ( test ) {
			test.addEventListener( 'click', () => {
				if ( ! emailOk() ) {
					email.focus();
					return;
				}
				test.disabled = true;
				test.classList.add( 'is-busy' );
				apiFetch( { path: '/swiftdash/v1/report/test', method: 'POST', data: { email: email.value.trim() } } )
					/* translators: %s: email address. */
					.then( ( res ) => toast( sprintf( __( 'Test report sent to %s.', 'swiftwebdev-dashboard-analytics' ), res.to ), 'success' ) )
					.catch( ( err ) => toast( ( err && err.message ) || __( 'Could not send the test report. Please try again.', 'swiftwebdev-dashboard-analytics' ), 'error' ) )
					.finally( () => {
						test.disabled = false;
						test.classList.remove( 'is-busy' );
					} );
			} );
		}

		// First-run welcome card: "Yes" turns on open after login, both answers save the report choice.
		const welcome = app.querySelector( '[data-sd-welcome]' );
		if ( welcome ) {
			const buttons = welcome.querySelectorAll( '[data-sd-welcome-answer]' );
			buttons.forEach( ( btn ) => {
				btn.addEventListener( 'click', () => {
					const values = Object.assign( JSON.parse( saved ), { weekly_report: welcome.querySelector( '[data-sd-welcome-report]' ).checked } );
					if ( 'yes' === btn.dataset.sdWelcomeAnswer ) {
						values.open_after_login = true;
					}
					buttons.forEach( ( b ) => ( b.disabled = true ) );
					btn.classList.add( 'is-busy' );
					apiFetch( { path: '/wp/v2/settings', method: 'POST', data: { swiftdash_settings: values } } )
						.then( () => savePrefs( { welcomed: true } ) )
						.then( () => ( window.location.href = welcome.dataset.dashboard ) )
						.catch( ( err ) => {
							toast( ( err && err.message ) || __( 'Could not save your choice. Please try again.', 'swiftwebdev-dashboard-analytics' ), 'error' );
							buttons.forEach( ( b ) => ( b.disabled = false ) );
							btn.classList.remove( 'is-busy' );
						} );
				} );
			} );
		}

		form.addEventListener( 'submit', ( e ) => {
			e.preventDefault();
			if ( ! emailOk() ) {
				email.focus();
				return;
			}
			const values = read();
			error.hidden = true;
			submit.disabled = true;
			submit.classList.add( 'is-busy' );
			apiFetch( { path: '/wp/v2/settings', method: 'POST', data: { swiftdash_settings: values } } )
				.then( () => {
					saved = JSON.stringify( values );
					// The logo preview always shows what the menu uses, so the menu can follow it right away.
					const menuLogo = document.querySelector( '.sd-menu-brand__logo' );
					const logoPreview = form.querySelector( '.sd-logo-field__preview' );
					if ( menuLogo && logoPreview ) {
						menuLogo.src = logoPreview.src;
					}
					toast( __( 'Settings saved.', 'swiftwebdev-dashboard-analytics' ), 'success' );
				} )
				.catch( ( err ) => {
					error.textContent = sprintf(
						/* translators: %s: error message from the server. */
						__( 'Settings were not saved: %s', 'swiftwebdev-dashboard-analytics' ),
						( err && err.message ) || __( 'unknown error', 'swiftwebdev-dashboard-analytics' )
					);
					error.hidden = false;
					submit.disabled = false;
				} )
				.finally( () => submit.classList.remove( 'is-busy' ) );
		} );
	}

	/* ---------- Settings screen: the section nav marks the card in view (aria-current) ---------- */

	const settingsNav = app.querySelector( '[data-sd-settings-nav]' );
	if ( settingsNav ) {
		const sections = new Map(); // card => link
		settingsNav.querySelectorAll( 'a' ).forEach( ( a ) => {
			const card = document.getElementById( a.hash.slice( 1 ) );
			if ( card ) {
				sections.set( card, a );
			} else {
				a.parentElement.remove(); // No card printed for this link.
			}
		} );
		const mark = ( link ) => {
			sections.forEach( ( a ) => a.removeAttribute( 'aria-current' ) );
			link.setAttribute( 'aria-current', 'true' );
			// Chip row on narrow screens: keep the current chip in view.
			if ( settingsNav.scrollWidth > settingsNav.clientWidth ) {
				settingsNav.scrollLeft = link.offsetLeft - ( settingsNav.clientWidth - link.offsetWidth ) / 2;
			}
		};
		// Current = the card with the largest share of itself on screen below the sticky bars (a card taller
		// than that room counts as whole when it fills it), so a short last card wins at the page bottom.
		// The bars' height is the offset anchor jumps use: page scroll-padding (admin bar) + card scroll-margin.
		const update = () => {
			const px = ( el, prop ) => parseFloat( getComputedStyle( el )[ prop ] ) || 0;
			const top = px( document.documentElement, 'scrollPaddingTop' ) + px( sections.keys().next().value, 'scrollMarginTop' );
			const room = window.innerHeight - top;
			let best = null;
			let most = 0;
			sections.forEach( ( a, card ) => {
				const box = card.getBoundingClientRect();
				const seen = ( Math.min( box.bottom, window.innerHeight ) - Math.max( box.top, top ) ) / Math.min( box.height, room );
				if ( seen > most ) {
					most = seen;
					best = a;
				}
			} );
			if ( best && 'true' !== best.getAttribute( 'aria-current' ) ) {
				mark( best );
			}
		};
		// Thresholds every 5% of a card, so the mark follows the scroll closely.
		const observer = new IntersectionObserver( update, { threshold: Array.from( { length: 21 }, ( _, i ) => i / 20 ) } );
		sections.forEach( ( a, card ) => observer.observe( card ) );
		settingsNav.addEventListener( 'click', ( e ) => e.target.closest( 'a' ) && mark( e.target.closest( 'a' ) ) );
	}

	/* ---------- Theme: applied at once, saved per user (POST swiftdash/v1/theme) ---------- */

	let shownTheme = app.getAttribute( 'data-sd-theme' ) || 'classic';
	let savedTheme = shownTheme;
	let themeSeq = 0;

	// Charts and other add-on views redraw on this event (detail.theme).
	const themeEvent = () => document.dispatchEvent( new CustomEvent( 'swiftdash:theme', { detail: { theme: shownTheme } } ) );

	function applyTheme( key ) {
		shownTheme = key;
		document.querySelectorAll( '.swiftdash' ).forEach( ( el ) => el.setAttribute( 'data-sd-theme', key ) );
		Array.from( document.body.classList ).filter( ( c ) => 0 === c.indexOf( 'sd-theme-' ) ).forEach( ( c ) => document.body.classList.remove( c ) );
		document.body.classList.add( 'sd-theme-' + key );
		let label = key;
		app.querySelectorAll( '[data-sd-theme-pick], input[name="sd-theme"]' ).forEach( ( el ) => {
			const on = ( el.dataset.sdThemePick || el.value ) === key;
			if ( 'INPUT' === el.tagName ) {
				el.checked = on;
			} else {
				el.setAttribute( 'aria-pressed', String( on ) );
			}
			label = on ? el.dataset.label : label;
		} );
		app.querySelectorAll( '[data-sd-theme-name]' ).forEach( ( el ) => ( el.textContent = label ) );
		themeEvent();
		return label;
	}

	function pickTheme( key ) {
		if ( key === shownTheme ) {
			return;
		}
		const label = applyTheme( key );
		const seq = ++themeSeq;
		// keepalive: the save still completes when the user leaves the page right after picking.
		apiFetch( { path: '/swiftdash/v1/theme', method: 'POST', data: { theme: key }, keepalive: true } )
			.then( () => {
				savedTheme = key;
				if ( seq === themeSeq ) {
					/* translators: %s: theme name, e.g. Dark. */
					toast( sprintf( __( 'Theme set to %s.', 'swiftwebdev-dashboard-analytics' ), label ), 'success' );
				}
			} )
			.catch( () => {
				if ( seq === themeSeq ) {
					applyTheme( savedTheme );
					toast( __( 'Could not save your theme. Please try again.', 'swiftwebdev-dashboard-analytics' ), 'error' );
				}
			} );
	}

	app.addEventListener( 'click', ( e ) => {
		const btn = e.target.closest( '[data-sd-theme-pick]' );
		if ( btn ) {
			pickTheme( btn.dataset.sdThemePick );
		}
	} );
	app.addEventListener( 'change', ( e ) => {
		if ( 'sd-theme' === e.target.name ) {
			pickTheme( e.target.value );
		}
	} );
	// Match my device: the colors change with the device setting, so views redraw then too.
	window.matchMedia( '(prefers-color-scheme: dark)' ).addEventListener( 'change', () => 'auto' === shownTheme && themeEvent() );

	/* ---------- Error panel retry: widgets listen for swiftdash:retry ---------- */

	app.addEventListener( 'click', ( e ) => {
		const retry = e.target.closest( '[data-sd-retry]' );
		if ( retry ) {
			retry.closest( '[data-sd-widget]' ).dispatchEvent( new CustomEvent( 'swiftdash:retry', { bubbles: true } ) );
		}
	} );

	window.swiftdash = { toast, confirm, icon, savePrefs };
}() );
