/* Shalento — shared site behaviour */
(function () {
    'use strict';

    document.documentElement.classList.add('js');

    var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var lenis = null;

    /* ---------- Smooth scrolling (Lenis) ---------- */
    function initSmoothScroll() {
        if (reduceMotion || !window.Lenis) return;

        lenis = new window.Lenis({
            autoRaf: true,
            // Time-based ease-out instead of the default lerp: each mouse-wheel notch glides rather than lurching forward
            duration: 1.2,
            easing: function (t) { return Math.min(1, 1.001 - Math.pow(2, -10 * t)); },
            // Leave wheel events a component already consumed to that component
            virtualScroll: function (data) { return !data.event.defaultPrevented; }
        });

        // In-page links: Lenis's own `anchors` option lets the native jump run too, which doubles the scroll
        document.addEventListener('click', function (event) {
            var link = event.target.closest('a[href^="#"]');
            var target = link && link.hash && document.getElementById(decodeURIComponent(link.hash.slice(1)));
            if (!target || event.defaultPrevented) return;

            event.preventDefault();
            history.pushState(null, '', link.hash);
            lenis.scrollTo(target);
            // Skip-link target is focusable (tabindex="-1"); keep its keyboard focus move
            if (target.hasAttribute('tabindex')) target.focus({ preventScroll: true });
        });
    }

    /* ---------- Sticky header: pins on scroll up, hides on scroll down ---------- */
    function initStickyHeader() {
        var header = document.getElementById('site-header');
        if (!header) return;

        var lastY = window.scrollY;
        var ticking = false;
        var stuck = false;

        function reset() {
            stuck = false;
            header.classList.remove('isStuck', 'isHidden', 'isReady');
        }

        function update() {
            ticking = false;
            var y = window.scrollY;
            var delta = y - lastY;
            // Header is absolute over the hero, so only pin once it has scrolled fully out of view
            var threshold = header.offsetHeight + 80;

            if (y <= 8) {
                reset();
            } else if (!stuck && y > threshold) {
                stuck = true;
                header.classList.add('isStuck', 'isHidden');
                // Enable the slide only after the hidden state is painted, so pinning never flashes
                requestAnimationFrame(function () { requestAnimationFrame(function () { if (stuck) header.classList.add('isReady'); }); });
            } else if (stuck && Math.abs(delta) > 4) {
                var menuOpen = header.querySelector('.siteNav.isOpen') || header.contains(document.activeElement);
                header.classList.toggle('isHidden', delta > 0 && !menuOpen);
            }
            if (Math.abs(delta) > 4) lastY = y;
        }

        window.addEventListener('scroll', function () {
            if (ticking) return;
            ticking = true;
            requestAnimationFrame(update);
        }, { passive: true });
        update();
    }

    /* ---------- Mobile navigation ---------- */
    function initNavigation() {
        var toggle = document.querySelector('.navToggle');
        var nav = document.getElementById('site-nav');
        if (!toggle || !nav) return;

        var desktop = window.matchMedia('(min-width: 1200px)');

        function setOpen(open) {
            toggle.setAttribute('aria-expanded', String(open));
            toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
            nav.classList.toggle('isOpen', open);
            document.body.classList.toggle('isNavOpen', open);
            // Lenis scrolls the window itself, so body overflow alone doesn't lock the page behind the menu
            if (lenis) open ? lenis.stop() : lenis.start();
            // Keep focus inside the full-screen menu: everything behind it is inert while open
            Array.prototype.forEach.call(document.querySelectorAll('.skipLink, #pageWrapper, .siteFooter'), function (el) {
                el.inert = open;
            });
            if (open) {
                var firstLink = nav.querySelector('a');
                if (firstLink) firstLink.focus();
            }
        }

        toggle.addEventListener('click', function () {
            setOpen(toggle.getAttribute('aria-expanded') !== 'true');
        });

        nav.addEventListener('click', function (event) {
            if (event.target.closest('a')) setOpen(false);
        });

        document.addEventListener('keydown', function (event) {
            if (event.key === 'Escape' && nav.classList.contains('isOpen')) {
                setOpen(false);
                toggle.focus();
            }
        });

        desktop.addEventListener('change', function (event) {
            if (event.matches) setOpen(false);
        });
    }

    /* ---------- Enquiry mailer: posts the form as JSON to send-enquiry.php (Brevo) ---------- */
    function sendEnquiry(form, type, button) {
        var fields = {};
        new FormData(form).forEach(function (value, key) {
            if (key === 'website') return;
            (fields[key] = fields[key] || []).push(String(value));
        });

        var error = form.querySelector('[data-send-error]');
        if (!error) {
            error = document.createElement('p');
            error.className = 'enquiryError';
            error.setAttribute('role', 'alert');
            error.setAttribute('data-send-error', '');
            button.insertAdjacentElement('afterend', error);
        }
        error.textContent = '';
        button.disabled = true;

        return fetch('send-enquiry.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ form: type, website: form.elements.website ? form.elements.website.value : '', fields: fields })
        }).then(function (response) {
            return response.json().catch(function () { return {}; }).then(function (result) {
                if (!response.ok || !result.ok) throw new Error(result.error || '');
            });
        }).catch(function (err) {
            error.textContent = err.message || 'We could not send your enquiry. Please try again or email us directly.';
            return Promise.reject(err);
        }).finally(function () { button.disabled = false; });
    }

    /* ---------- Success popup, shown after either form is sent ---------- */
    function showSuccess() {
        var el = document.getElementById('enquirySuccessModal');
        if (!el || !window.bootstrap) return;
        // Lenis scrolls the window itself, so stop it while the popup is open
        el.addEventListener('show.bs.modal', function () { if (lenis) lenis.stop(); }, { once: true });
        el.addEventListener('hidden.bs.modal', function () { if (lenis) lenis.start(); }, { once: true });
        window.bootstrap.Modal.getOrCreateInstance(el).show();
    }

    /* ---------- Enquiry modal (Bootstrap) ---------- */
    function initEnquiryModal() {
        var modal = document.getElementById('enquiryModal');
        var form = document.getElementById('enquiryForm');
        if (!modal || !form) return;

        // Lenis scrolls the window itself, so Bootstrap's body overflow lock alone doesn't stop the page behind
        modal.addEventListener('show.bs.modal', function () { if (lenis) lenis.stop(); });
        modal.addEventListener('hidden.bs.modal', function () {
            if (lenis) lenis.start();
            form.reset();
        });

        form.addEventListener('submit', function (event) {
            event.preventDefault();
            sendEnquiry(form, 'enquiry', form.querySelector('[type="submit"]')).then(function () {
                modal.addEventListener('hidden.bs.modal', showSuccess, { once: true });
                window.bootstrap.Modal.getInstance(modal).hide();
            }, function () {});
        });
    }

    /* ---------- Contact form: accessible inline errors, then send ---------- */
    function initContactForm() {
        var form = document.querySelector('[data-contact-form]');
        if (!form) return;

        function clearError(field) {
            var error = document.getElementById(field.getAttribute('aria-describedby') || '');
            if (error && error.classList.contains('enquiryError')) error.remove();
            field.removeAttribute('aria-invalid');
            field.removeAttribute('aria-describedby');
        }

        function showError(field, index) {
            clearError(field);
            var error = document.createElement('p');
            error.className = 'enquiryError';
            error.id = 'contact-error-' + index;
            error.textContent = field.validity.typeMismatch ? 'Enter a valid email address.' : field.getAttribute('data-error');
            // After the wrapping label (or the consent label), so the message is not part of the field's accessible name
            (field.closest('label') || field).insertAdjacentElement('afterend', error);
            field.setAttribute('aria-invalid', 'true');
            field.setAttribute('aria-describedby', error.id);
        }

        form.addEventListener('input', function (event) { clearError(event.target); });

        form.addEventListener('submit', function (event) {
            event.preventDefault();
            // Honeypot: bots fill the hidden field, people never see it
            if (form.elements.website.value) return;

            var firstInvalid = null;
            Array.prototype.forEach.call(form.querySelectorAll('[required]'), function (field, index) {
                if (field.checkValidity()) return clearError(field);
                showError(field, index);
                firstInvalid = firstInvalid || field;
            });
            if (firstInvalid) return firstInvalid.focus();

            sendEnquiry(form, 'contact', form.querySelector('[type="submit"]')).then(function () {
                form.reset();
                showSuccess();
            }, function () {});
        });
    }

    /* ---------- Hero carousel (Bootstrap) ---------- */
    function initHeroCarousel() {
        var el = document.getElementById('heroSlides');
        if (!el || !window.bootstrap) return;

        // Later slides are lazy (off-screen at load); fetch them once the page is idle so the first transition never fades to an empty slide
        window.addEventListener('load', function () {
            Array.prototype.forEach.call(el.querySelectorAll('img[loading="lazy"]'), function (img) {
                img.loading = 'eager';
            });
        });

        var carousel = new window.bootstrap.Carousel(el, {
            interval: 6000,
            ride: reduceMotion ? false : 'carousel',
            pause: 'hover',
            touch: true,
            wrap: true
        });

        // The slides sit behind the overlay and copy, so Bootstrap's own touch handler on the carousel never sees the swipe; listen on the whole hero instead
        var hero = el.closest('.heroCarousel');
        var startX = 0;
        var startY = 0;
        hero.addEventListener('touchstart', function (event) {
            startX = event.changedTouches[0].clientX;
            startY = event.changedTouches[0].clientY;
        }, { passive: true });
        hero.addEventListener('touchend', function (event) {
            var dx = event.changedTouches[0].clientX - startX;
            var dy = event.changedTouches[0].clientY - startY;
            if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
            if (dx < 0) carousel.next(); else carousel.prev();
        }, { passive: true });
    }

    /* ---------- Splide sliders ----------
       Every slider loops + autoplays only while it has more slides than perPage;
       otherwise it stays a static row. Options are mobile-first (min-width breakpoints). */
    var sliderBase = {
        arrows: false,
        pagination: true,
        perMove: 1,
        speed: 700,
        interval: 4000,
        pauseOnHover: true,
        pauseOnFocus: true,
        mediaQuery: 'min'
    };

    // ≥1200 sizes use the CSS --px scale unit so sliders shrink with the design on laptops
    var sliderConfigs = {
        services: { perPage: 1, gap: 16, breakpoints: { 768: { perPage: 2, gap: 22 }, 1200: { destroy: true } } },
        process: { perPage: 1, gap: 0, breakpoints: { 576: { perPage: 2 }, 992: { perPage: 3 }, 1200: { perPage: 5 } } },
        features: {
            perPage: 1,
            gap: 16,
            breakpoints: { 768: { perPage: 2 } },
            // Vertical + mousewheel only where a pointer is likely; wheel scrubs the slides anywhere over the section, then releases to the page at either end
            vertical: { minWidth: 992, options: { direction: 'ttb', height: 'calc(583 * var(--px))', perPage: 2, gap: 'calc(18 * var(--px))', scrub: true, breakpoints: {} } }
        },
        treatments: { perPage: 1, gap: 16, breakpoints: { 576: { perPage: 2 }, 992: { perPage: 3, gap: 24 }, 1200: { destroy: true } } },
        network: { perPage: 1, gap: 16, breakpoints: { 1200: { destroy: true } } },
        logos: { perPage: 2, gap: 16, breakpoints: { 576: { perPage: 3 }, 992: { perPage: 4, gap: 24 }, 1200: { perPage: 5, gap: 'calc(24 * var(--px))' } } },
        testimonials: { perPage: 1, gap: 16, breakpoints: { 768: { perPage: 2, gap: 24 }, 1200: { perPage: 3, gap: 'calc(24 * var(--px))' } } }
    };

    function resolveOptions(config) {
        var width = window.innerWidth;
        var options = Object.assign({}, config);

        if (config.vertical && width >= config.vertical.minWidth) {
            options = Object.assign(options, config.vertical.options);
        }
        delete options.vertical;

        // Effective values for the current width (Splide applies the same breakpoints itself)
        var effective = Object.assign({}, options);
        Object.keys(options.breakpoints || {}).map(Number).sort(function (a, b) { return a - b; }).forEach(function (bp) {
            if (width >= bp) Object.assign(effective, options.breakpoints[bp]);
        });

        return { options: options, effective: effective };
    }

    function initSlider(el) {
        var config = sliderConfigs[el.getAttribute('data-slider')];
        if (!config || !window.Splide) return;

        var count = el.querySelectorAll('.splide__list > .splide__slide').length;
        var instance = null;
        var signature = '';
        var scrubbing = false;

        function stateFor(resolved) {
            var loop = !resolved.effective.destroy && count > (resolved.effective.perPage || 1);
            return { loop: loop, key: loop + '|' + (resolved.options.direction || 'ltr') };
        }

        function mount() {
            var resolved = resolveOptions(Object.assign({}, sliderBase, config));
            var state = stateFor(resolved);
            signature = state.key;

            // A wheel-scrubbed slider must have ends (no loop, no autoplay), otherwise it never releases the page scroll
            var scrub = !!resolved.options.scrub;
            instance = new window.Splide(el, Object.assign(resolved.options, {
                type: state.loop && !scrub ? 'loop' : 'slide',
                autoplay: state.loop && !scrub && !reduceMotion,
                drag: state.loop
            }));
            instance.mount();
            scrubbing = scrub;
            el.dispatchEvent(new CustomEvent('slider:mounted', { detail: { splide: instance, looping: state.loop } }));
        }

        mount();

        // Wheel scrub: while the section is on screen the wheel steps the slides; at either end it falls through to the page
        var area = el.closest('.sectionSpace');
        if (area) {
            var lastGo = 0;
            area.addEventListener('wheel', function (event) {
                if (!scrubbing || event.ctrlKey || Math.abs(event.deltaY) < Math.abs(event.deltaX)) return;

                var box = area.getBoundingClientRect();
                var vh = window.innerHeight;
                if (box.top > vh * 0.3 || box.bottom < vh * 0.7) return;

                var dir = event.deltaY > 0 ? 1 : -1;
                var atEdge = dir > 0 ? instance.index >= instance.Components.Controller.getEnd() : instance.index <= 0;
                var now = Date.now();
                // Swallow trackpad inertia right after a step so it doesn't leak into the page at the edge
                if (atEdge && now - lastGo > 500) return;

                event.preventDefault();
                if (!atEdge && now - lastGo > 450) {
                    lastGo = now;
                    instance.go(dir > 0 ? '>' : '<');
                }
            }, { passive: false });
        }

        var timer;
        window.addEventListener('resize', function () {
            clearTimeout(timer);
            timer = setTimeout(function () {
                var next = stateFor(resolveOptions(Object.assign({}, sliderBase, config)));
                if (next.key !== signature) {
                    instance.destroy(true);
                    mount();
                }
            }, 200);
        });
    }

    /* ---------- How it works: step-by-step activation ---------- */
    function initProcessSteps() {
        var root = document.querySelector('[data-slider="process"]');
        if (!root) return;

        var index = 0;
        var timer = null;
        var inView = false;
        var isStatic = false;

        function steps() {
            return root.querySelectorAll('.splide__list > .stepItem:not(.splide__slide--clone)');
        }

        function paint() {
            Array.prototype.forEach.call(steps(), function (step, n) {
                step.classList.toggle('isActive', n === index);
                step.classList.toggle('isComplete', n < index);
            });
        }

        function clear() {
            Array.prototype.forEach.call(steps(), function (step) {
                step.classList.remove('isActive', 'isComplete');
            });
        }

        function stop() {
            clearInterval(timer);
            timer = null;
        }

        function start() {
            stop();
            if (!isStatic || !inView) return;
            paint();
            if (reduceMotion) return;
            timer = setInterval(function () {
                index = (index + 1) % steps().length;
                paint();
            }, 2600);
        }

        // While the slider loops, Splide's own is-active class drives the highlight
        root.addEventListener('slider:mounted', function (event) {
            isStatic = !event.detail.looping;
            index = 0;
            if (isStatic) {
                start();
            } else {
                stop();
                clear();
            }
        });

        if ('IntersectionObserver' in window) {
            new IntersectionObserver(function (entries) {
                inView = entries[0].isIntersecting;
                if (inView) start(); else stop();
            }, { threshold: 0.35 }).observe(root);
        } else {
            inView = true;
        }
    }

    /* ---------- Scroll reveal ---------- */
    function initReveal() {
        var items = document.querySelectorAll('[data-animate]');
        if (!items.length) return;

        if (reduceMotion || !('IntersectionObserver' in window)) {
            Array.prototype.forEach.call(items, function (item) { item.classList.add('isVisible'); });
            return;
        }

        var observer = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                if (entry.isIntersecting) {
                    entry.target.classList.add('isVisible');
                    observer.unobserve(entry.target);
                }
            });
        }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });

        Array.prototype.forEach.call(items, function (item) { observer.observe(item); });
    }

    initSmoothScroll();
    initNavigation();
    initStickyHeader();
    initHeroCarousel();
    initEnquiryModal();
    initContactForm();
    initProcessSteps();
    Array.prototype.forEach.call(document.querySelectorAll('[data-slider]'), initSlider);
    initReveal();
})();
