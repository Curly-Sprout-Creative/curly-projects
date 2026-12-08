/**
 * Interactive preview — the single project page's device mockup.
 *
 * The card preview pans as the page scrolls (preview.js); on a project page the
 * mockup sits still and the visitor drives it: the wheel scrolls the screenshots
 * inside the frames, a click-drag grabs and pulls them, and the arrow keys work
 * once the preview has focus.
 *
 * Both frames always share one progress value (offset / travel of the desktop
 * frame), so the browser and the phone scroll through their captures together,
 * exactly as they do on the cards.
 *
 * Touch is left alone: dragging with a finger would fight the page's own
 * vertical scroll, so on touch devices the frames stay parked on the hero.
 */
( function () {
	var CFG = {
		easing: 0.18, // 0..1 — how hard the screens chase the pointer
		dragThreshold: 4, // px of movement before a drag swallows the click
		wheelFactor: 1, // multiplier on the wheel delta
		hintOffset: 18, // px between the cursor and the hint bubble
		hintTimeout: 3500 // ms the hint stays up on a still hover
	};

	var previews = Array.prototype.slice.call(
		document.querySelectorAll( '.csc-preview--interactive' )
	);
	if ( ! previews.length ) {
		return;
	}

	var instances = [];

	function clamp( value, min, max ) {
		return value < min ? min : ( value > max ? max : value );
	}

	function build( preview ) {
		var items = [];

		Array.prototype.forEach.call(
			preview.querySelectorAll( '.csc-preview__shot' ),
			function ( shot ) {
				var pan = shot.querySelector( '.csc-preview__pan' );
				var img = pan && pan.querySelector( 'img' );
				if ( ! pan || ! img ) {
					return;
				}
				items.push( { pan: pan, shot: shot, img: img, travel: 0, cur: 0 } );
			}
		);

		return {
			preview: preview,
			items: items,
			dragTravel: 0, // travel of the desktop frame, the shared driver
			progress: 0, // 0 = top of the page, 1 = bottom
			cur: 0,
			target: 0,
			raf: null,
			dragging: false,
			moved: 0,
			startY: 0,
			startX: 0,
			startOffset: 0,
			hint: null,
			hintTimer: null,
			hintSpent: false // after the first scroll/drag the hint stops coming back
		};
	}

	function measure( inst ) {
		var driver = 0;

		inst.items.forEach( function ( item, index ) {
			// The image's rendered height is the reliable measure; the pan wrapper
			// is absolutely positioned, so scrollHeight can under-report.
			var height = item.img.getBoundingClientRect().height;
			item.travel = Math.max( 0, height - item.shot.clientHeight );
			if ( index === 0 ) {
				driver = item.travel;
			}
		} );

		inst.dragTravel = driver;
		if ( inst.dragTravel < 1 ) {
			inst.progress = 0;
		}
		apply( inst );
	}

	function paint( inst ) {
		var offset = -inst.progress;

		inst.items.forEach( function ( item ) {
			item.cur = offset * item.travel;
			item.pan.style.transform = 'translate3d(0,' + item.cur.toFixed( 2 ) + 'px,0)';
		} );
	}

	function apply( inst ) {
		paint( inst );
	}

	function tick( inst ) {
		var delta = inst.target - inst.progress;

		if ( Math.abs( delta ) > 0.0005 ) {
			inst.progress += delta * CFG.easing;
			paint( inst );
			inst.raf = window.requestAnimationFrame( function () {
				tick( inst );
			} );
		} else {
			inst.progress = inst.target;
			paint( inst );
			inst.raf = null;
		}
	}

	function kick( inst ) {
		if ( inst.raf === null ) {
			inst.raf = window.requestAnimationFrame( function () {
				tick( inst );
			} );
		}
	}

	function setTarget( inst, value, immediate ) {
		inst.target = clamp( value, 0, 1 );

		if ( immediate ) {
			inst.progress = inst.target;
			paint( inst );
			return;
		}

		kick( inst );
	}

	function onWheel( inst, event ) {
		if ( inst.dragTravel < 1 ) {
			return;
		}

		// Only take the wheel while the screenshot still has room to move in the
		// direction asked for; at either end the page scrolls as usual.
		var delta = event.deltaY * CFG.wheelFactor;
		var atTop = inst.target <= 0.0001 && delta < 0;
		var atEnd = inst.target >= 0.9999 && delta > 0;

		if ( atTop || atEnd ) {
			return;
		}

		event.preventDefault();
		spendHint( inst );
		setTarget( inst, inst.target + delta / inst.dragTravel );
	}

	function onPointerDown( inst, event ) {
		if ( event.pointerType && event.pointerType !== 'mouse' ) {
			return;
		}
		if ( inst.dragTravel < 1 ) {
			return;
		}

		inst.dragging = true;
		inst.moved = 0;
		inst.startY = event.clientY;
		inst.startX = event.clientX;
		inst.startOffset = inst.target * inst.dragTravel;
		inst.preview.classList.add( 'is-dragging' );

		if ( inst.preview.setPointerCapture ) {
			try {
				inst.preview.setPointerCapture( event.pointerId );
			} catch ( e ) {
				// Older browsers: no capture, the window listeners still work.
			}
		}
	}

	function onPointerMove( inst, event ) {
		if ( ! inst.dragging ) {
			return;
		}

		var dy = event.clientY - inst.startY;
		var dx = event.clientX - inst.startX;
		inst.moved = Math.max( inst.moved, Math.abs( dy ) + Math.abs( dx ) );

		if ( inst.moved < CFG.dragThreshold ) {
			return;
		}

		event.preventDefault();
		spendHint( inst );
		setTarget( inst, ( inst.startOffset - dy ) / inst.dragTravel );
	}

	function onPointerUp( inst ) {
		if ( ! inst.dragging ) {
			return;
		}

		inst.dragging = false;
		inst.preview.classList.remove( 'is-dragging' );
	}

	// A drag that moved should not also follow the link under the pointer.
	function onClickCapture( inst, event ) {
		if ( inst.moved > CFG.dragThreshold ) {
			event.preventDefault();
			event.stopPropagation();
			inst.moved = 0;
		}
	}

	function onKeyDown( inst, event ) {
		var step = 0.12;
		var key = event.key;

		if ( key === 'ArrowDown' || key === 'PageDown' ) {
			step = key === 'PageDown' ? 0.5 : step;
		} else if ( key === 'ArrowUp' || key === 'PageUp' ) {
			step = -( key === 'PageUp' ? 0.5 : step );
		} else if ( key === 'Home' ) {
			event.preventDefault();
			setTarget( inst, 0 );
			return;
		} else if ( key === 'End' ) {
			event.preventDefault();
			setTarget( inst, 1 );
			return;
		} else {
			return;
		}

		event.preventDefault();
		setTarget( inst, inst.target + step );
	}

	function createHint( inst ) {
		var text = inst.preview.getAttribute( 'data-csc-hint' );

		if ( ! text ) {
			return;
		}

		var hint = document.createElement( 'div' );
		hint.className = 'csc-preview__hint';
		hint.setAttribute( 'aria-hidden', 'true' );
		hint.textContent = text;
		inst.preview.appendChild( hint );
		inst.hint = hint;
	}

	function moveHint( inst, event ) {
		if ( ! inst.hint || inst.hintSpent ) {
			return;
		}

		var rect = inst.preview.getBoundingClientRect();
		var x = event.clientX - rect.left + CFG.hintOffset;
		var y = event.clientY - rect.top + CFG.hintOffset;

		// Flip to the other side of the cursor near the right/bottom edges.
		if ( x + inst.hint.offsetWidth > rect.width - 8 ) {
			x = event.clientX - rect.left - inst.hint.offsetWidth - CFG.hintOffset;
		}
		if ( y + inst.hint.offsetHeight > rect.height - 8 ) {
			y = event.clientY - rect.top - inst.hint.offsetHeight - CFG.hintOffset;
		}

		inst.hint.style.transform = 'translate3d(' + Math.max( 8, x ) + 'px,' + Math.max( 8, y ) + 'px,0)';
	}

	function showHint( inst ) {
		if ( ! inst.hint || inst.hintSpent ) {
			return;
		}

		inst.hint.classList.add( 'is-visible' );
		window.clearTimeout( inst.hintTimer );
		inst.hintTimer = window.setTimeout( function () {
			hideHint( inst );
		}, CFG.hintTimeout );
	}

	function hideHint( inst ) {
		if ( ! inst.hint ) {
			return;
		}

		inst.hint.classList.remove( 'is-visible' );
		window.clearTimeout( inst.hintTimer );
	}

	function spendHint( inst ) {
		inst.hintSpent = true;
		hideHint( inst );
	}

	function bind( inst ) {
		var preview = inst.preview;

		createHint( inst );

		preview.addEventListener( 'wheel', function ( event ) {
			onWheel( inst, event );
		}, { passive: false } );

		preview.addEventListener( 'pointerdown', function ( event ) {
			onPointerDown( inst, event );
		} );
		window.addEventListener( 'pointermove', function ( event ) {
			onPointerMove( inst, event );
		} );
		window.addEventListener( 'pointerup', function () {
			onPointerUp( inst );
		} );
		window.addEventListener( 'pointercancel', function () {
			onPointerUp( inst );
		} );
		preview.addEventListener( 'click', function ( event ) {
			onClickCapture( inst, event );
		}, true );
		preview.addEventListener( 'keydown', function ( event ) {
			onKeyDown( inst, event );
		} );
		preview.addEventListener( 'dragstart', function ( event ) {
			event.preventDefault();
		} );

		if ( inst.hint ) {
			preview.addEventListener( 'pointerenter', function ( event ) {
				if ( event.pointerType !== 'touch' ) {
					showHint( inst );
				}
			} );
			preview.addEventListener( 'pointermove', function ( event ) {
				moveHint( inst, event );
			} );
			preview.addEventListener( 'pointerleave', function () {
				hideHint( inst );
			} );
			preview.addEventListener( 'focus', function () {
				// Keyboard focus has no cursor: park the hint in the middle.
				inst.hint.style.transform = 'translate3d(50%,24px,0)';
				inst.hint.style.left = '0';
				showHint( inst );
			} );
			preview.addEventListener( 'blur', function () {
				hideHint( inst );
			} );
		}

		inst.items.forEach( function ( item ) {
			item.img.addEventListener( 'load', function () {
				measure( inst );
			} );
		} );
	}

	function init() {
		instances = previews.map( build );

		instances.forEach( function ( inst ) {
			bind( inst );
			measure( inst );
			setTarget( inst, 0, true );
		} );

		window.addEventListener( 'resize', function () {
			instances.forEach( measure );
		} );
		window.addEventListener( 'load', function () {
			instances.forEach( measure );
		} );
	}

	if ( document.readyState === 'loading' ) {
		document.addEventListener( 'DOMContentLoaded', init );
	} else {
		init();
	}
} )();
