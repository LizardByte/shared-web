import {
    describe,
    expect,
    it,
    jest,
    beforeEach,
    afterEach
} from '@jest/globals';

// We need to mock the module BEFORE importing the module that uses it
jest.mock('../src/js/load-script', () => {
    return jest.fn(function(url, callback) {
        if (callback) setTimeout(callback, 0);
        return true;
    });
});

const loadScript = require('../src/js/load-script');
const initCrowdIn = require('../src/js/crowdin');

const delayedPickerMarkup = `
    <div id="crowdin-language-picker" class="cr-position-bottom-left"
         style="position: absolute; left: auto; bottom: auto;">
        <div class="cr-picker-button"></div>
        <div class="cr-picker-submenu"></div>
    </div>
`;

describe('initCrowdIn', () => {
    beforeEach(() => {
        // Mock DOM elements
        globalThis.document.body.innerHTML = `
            <div id="crowdin-language-picker">
                <div class="cr-picker-button"></div>
                <div class="cr-picker-submenu"></div>
                <div class="cr-selected"></div>
            </div>

        `;

        // Mock console.error
        jest.spyOn(console, 'error').mockImplementation(() => {});

        // Mock window.proxyTranslator
        globalThis.window.proxyTranslator = {
            init: jest.fn()
        };

        globalThis.i18nextify = {
            i18next: { use: jest.fn() },
            init: jest.fn(),
        };

        // Use fake timers to control setTimeout
        jest.useFakeTimers();

        // Reset fetch interceptor flag so each test starts clean
        delete globalThis._crowdinMirrorInstalled;
    });

    afterEach(() => {
        jest.clearAllMocks();
        jest.useRealTimers();
        delete globalThis.window.proxyTranslator;
        delete globalThis.window.i18nextify;
        delete globalThis._crowdinMirrorInstalled;
    });

    it('should validate project parameter', () => {
        initCrowdIn('InvalidProject');
        expect(console.error).toHaveBeenCalledWith('Invalid project. Must be "LizardByte" or "LizardByte-docs"');
    });

    it('should validate platform parameter', () => {
        initCrowdIn('LizardByte', 'invalidPlatform');
        expect(console.error).toHaveBeenCalledWith(
            'Invalid UI. Must be "dockle" or "jekyll"'
        );
    });

    it('should request Crowdin only after the page load event', () => {
        const readyState = jest.spyOn(document, 'readyState', 'get').mockReturnValue('loading');

        try {
            initCrowdIn();
            expect(loadScript).not.toHaveBeenCalled();

            globalThis.dispatchEvent(new Event('load'));
            expect(loadScript).not.toHaveBeenCalled();

            jest.advanceTimersByTime(0);
            expect(loadScript).toHaveBeenCalledTimes(1);
            expect(loadScript).toHaveBeenCalledWith(
                'https://website-translator.app.crowdin.net/assets/proxy-translator.js',
                expect.any(Function)
            );
            jest.runAllTimers();
            expect(globalThis.proxyTranslator.init).toHaveBeenCalled();
        } finally {
            readyState.mockRestore();
        }
    });

    it('should leave the docs usable if the Crowdin script fails', () => {
        loadScript.mockImplementationOnce((url, callback) => callback(new Error('Crowdin unavailable')));

        initCrowdIn();

        expect(globalThis.proxyTranslator.init).not.toHaveBeenCalled();
    });

    it('should initialize proxyTranslator with LizardByte settings', () => {
        initCrowdIn();

        // Simulate script loading
        jest.runAllTimers();

        expect(globalThis.proxyTranslator.init).toHaveBeenCalledWith(
            expect.objectContaining({
                baseUrl: "http://localhost",
                distribution: "458f881791aebba1d4dde491bw4",
                defaultLanguage: "en"
            })
        );
    });

    it('should only pass supported Website Translator options', () => {
        initCrowdIn();

        // Simulate script loading
        jest.runAllTimers();

        const options = globalThis.proxyTranslator.init.mock.calls[0][0];
        expect(Object.keys(options).sort()).toEqual([
            'baseUrl',
            'crawlerIgnoreClasses',
            'defaultLanguage',
            'distribution',
            'languageRoutingMethod',
            'languageTitles',
            'position',
            'poweredBy',
            'showDefaultLanguageInUrl',
            'submenuPosition',
        ]);
    });

    it('should exclude code blocks before Crowdin scans highlighted content', () => {
        globalThis.document.body.innerHTML = [
            '<p>Run <code>sudo modprobe uhid</code> first.</p>',
            '<div class="fragment"><div class="line">sudo modprobe uhid</div></div>',
            '<pre>sudo usermod -aG input $USER</pre>',
        ].join('');

        globalThis.proxyTranslator.init.mockImplementation(() => {
            const fragment = document.querySelector('.fragment');
            const pre = document.querySelector('pre');

            expect(fragment.classList.contains('crowdin-ignore-code')).toBe(true);
            expect(pre.classList.contains('crowdin-ignore-code')).toBe(true);
            expect(fragment.getAttribute('translate')).toBe('no');
            expect(pre.getAttribute('translate')).toBe('no');
            expect(document.querySelector('p code').hasAttribute('translate')).toBe(false);
            expect(document.querySelector('p code').classList.contains('crowdin-ignore-code')).toBe(false);

            fragment.innerHTML = '<code><span>sudo</span> modprobe uhid</code>';
            expect(fragment.querySelector('code').closest('.crowdin-ignore-code')).toBe(fragment);
        });

        initCrowdIn();
        jest.runAllTimers();

        expect(globalThis.proxyTranslator.init).toHaveBeenCalledTimes(1);
        expect(globalThis.proxyTranslator.init.mock.calls[0][0].crawlerIgnoreClasses).toEqual([
            'crowdin-ignore-code',
        ]);
    });

    it('should install whitespace preservation before Crowdin initializes', () => {
        globalThis.proxyTranslator.init.mockImplementation(() => {
            expect(globalThis.i18nextify.i18next.use).toHaveBeenCalledWith(expect.objectContaining({
                type: 'postProcessor',
                name: 'crowdin-preserve-whitespace',
                process: expect.any(Function),
            }));
        });

        initCrowdIn();
        jest.runAllTimers();
    });

    it.each([
        ['wrapped text before a link', 'Until a repository transfers, keep using\nits location in the ',
            'Until a repository transfers, keep using\nits location in the',
            'Until a repository transfers, keep using\nits location in the '],
        ['wrapped text after code', ' are planned to become forwarding pages\nthat guide visitors.',
            'are planned to become forwarding pages\nthat guide visitors.',
            ' are planned to become forwarding pages\nthat guide visitors.'],
        ['wrapped text between links', ', and\n', ', and', ', and\n'],
        ['translated text', ' Read the\nproject notes ', ' Projektberichte lesen ', ' Projektberichte lesen '],
        ['nonbreaking whitespace', '\u00a0Read the\nnotes\t', 'Hinweise lesen', '\u00a0Hinweise lesen\t'],
        ['unspaced punctuation', '.', '.', '.'],
        ['unspaced text', 'Notes', 'Hinweise', 'Hinweise'],
        ['whitespace only', ' \n', '', ' \n'],
    ])('should preserve source boundaries for %s', (label, source, translation, expected) => {
        initCrowdIn();
        jest.runAllTimers();

        const processor = globalThis.i18nextify.i18next.use.mock.calls[0][0];
        expect(processor.process(translation, [source.trim()], { defaultValue: source })).toBe(expected);
    });

    it.each([
        [undefined, {}],
        ['Text', undefined],
        [null, { defaultValue: ' Text ' }],
        [42, { defaultValue: ' Text ' }],
        ['Text', {}],
        ['Text', { defaultValue: null }],
    ])('should leave non-text translations or missing source text unchanged (%j, %j)', (value, options) => {
        initCrowdIn();
        jest.runAllTimers();

        const processor = globalThis.i18nextify.i18next.use.mock.calls[0][0];
        expect(processor.process(value, ['key'], options)).toBe(value);
    });

    it.each([
        [{}, ['crowdin-preserve-whitespace']],
        [{ postProcess: 'existing' }, ['existing', 'crowdin-preserve-whitespace']],
        [{ postProcess: ['first', 'second'] }, ['first', 'second', 'crowdin-preserve-whitespace']],
    ])('should append whitespace processing to renderer options %j', (options, expected) => {
        const renderer = globalThis.i18nextify;
        const originalInit = renderer.init;
        const result = { start: jest.fn() };
        const callback = jest.fn();
        originalInit.mockReturnValue(result);
        const originalOptions = { ...options, lng: 'de' };

        initCrowdIn();
        jest.runAllTimers();

        expect(renderer.init(originalOptions, callback)).toBe(result);
        expect(originalInit).toHaveBeenCalledWith({ ...originalOptions, postProcess: expected }, callback);
        expect(originalInit.mock.contexts[0]).toBe(renderer);
        expect(originalOptions).toEqual({ ...options, lng: 'de' });
    });

    it.each([
        ['fallback text', ', and\n', ', and', ', and\n'],
        ['instant translation', ' Read the\nnotes ', ' Hinweise lesen ', ' Hinweise lesen '],
    ])('should preserve %s returned after missing-key postprocessing', (label, source, value, expected) => {
        const renderer = globalThis.i18nextify;
        const originalInit = renderer.init;
        const originalHandler = jest.fn().mockReturnValue(value);
        const options = { parseMissingKeyHandler: originalHandler };
        const translationOptions = { defaultValue: source };

        initCrowdIn();
        jest.runAllTimers();
        renderer.init(options);
        const wrappedOptions = originalInit.mock.calls[0][0];

        expect(wrappedOptions.parseMissingKeyHandler(source.trim(), source, translationOptions)).toBe(expected);
        expect(originalHandler).toHaveBeenCalledWith(source.trim(), source, translationOptions);
        expect(originalHandler.mock.contexts[0]).toBe(wrappedOptions);
        expect(options.parseMissingKeyHandler).toBe(originalHandler);
    });

    it('should avoid the whitespace observer loop that froze Doxygen pages', async () => {
        document.body.innerHTML = '<div class="fragment"><span>code</span> example\n</div>';
        const observer = jest.spyOn(globalThis, 'MutationObserver');

        try {
            initCrowdIn('LizardByte-docs', 'dockle');
            jest.advanceTimersByTime(0);
            const html = document.body.innerHTML;
            const processor = globalThis.i18nextify.i18next.use.mock.calls[0][0];

            for (let i = 0; i < 10; i++) {
                expect(processor.process('Translated', ['Text'], { defaultValue: ' Text\n' })).toBe(' Translated\n');
                await Promise.resolve();
            }
            jest.advanceTimersByTime(5000);

            expect(observer).not.toHaveBeenCalled();
            expect(document.body.innerHTML).toBe(html);
            expect(jest.getTimerCount()).toBe(0);
        } finally {
            observer.mockRestore();
        }
    });

    it('should configure each Crowdin renderer only once', () => {
        initCrowdIn();
        jest.runAllTimers();
        const wrappedInit = globalThis.i18nextify.init;

        initCrowdIn();
        jest.runAllTimers();

        expect(globalThis.i18nextify.i18next.use).toHaveBeenCalledTimes(1);
        expect(globalThis.i18nextify.init).toBe(wrappedInit);
    });

    it('should initialize proxyTranslator with LizardByte-docs settings', () => {
        initCrowdIn('LizardByte-docs');

        // Simulate script loading
        jest.runAllTimers();

        expect(globalThis.proxyTranslator.init).toHaveBeenCalledWith(
            expect.objectContaining({
                baseUrl: "http://localhost",
                distribution: "d6c830ba4b41106fefe5d391bw4",
                defaultLanguage: "en"
            })
        );
    });

    it('should leave native positioning in place for Jackal sites', () => {
        const container = document.getElementById('crowdin-language-picker');
        container.classList.add('cr-position-bottom-left');

        initCrowdIn('LizardByte', 'jekyll');

        jest.runAllTimers();

        expect(globalThis.proxyTranslator.init).toHaveBeenCalledWith(expect.objectContaining({
            position: 'bottom-left',
            submenuPosition: 'top-left',
        }));
        expect(container.classList.contains('cr-position-bottom-left')).toBe(true);
        expect(container.classList.contains('dockle-crowdin-picker')).toBe(false);
    });

    it('should not poll for the picker on Jekyll sites', () => {
        document.body.innerHTML = '';
        initCrowdIn('LizardByte-docs', 'jekyll');
        jest.advanceTimersByTime(0);

        expect(globalThis.proxyTranslator.init).toHaveBeenCalledTimes(1);
        expect(jest.getTimerCount()).toBe(0);
    });

    it('should apply consistent Dockle styling', () => {
        const container = document.getElementById('crowdin-language-picker');
        container.style.cssText = 'position: absolute; left: auto; bottom: auto; top: 2px;';

        initCrowdIn('LizardByte', 'dockle');
        jest.runAllTimers();

        expect(container.classList.contains('cr-position-bottom-left')).toBe(false);
        expect(container.classList.contains('dockle-crowdin-picker')).toBe(true);
        expect(container.style.position).toBe('');
        expect(container.style.left).toBe('');
        expect(container.style.bottom).toBe('');
        expect(container.style.top).toBe('2px');
        expect(document.body.lastElementChild).toBe(container);
    });

    it('should wait for the Dockle language picker before applying styling', () => {
        globalThis.document.body.innerHTML = '';

        initCrowdIn('LizardByte', 'dockle');
        jest.advanceTimersByTime(0);
        globalThis.document.body.insertAdjacentHTML('beforeend', delayedPickerMarkup);
        jest.advanceTimersByTime(50);

        const container = document.getElementById('crowdin-language-picker');
        expect(container.classList.contains('dockle-crowdin-picker')).toBe(true);
        expect(container.style.position).toBe('');
        expect(container.style.left).toBe('');
        expect(container.style.bottom).toBe('');
    });

    it('should stop retrying platform styling after the retry limit', () => {
        globalThis.document.body.innerHTML = '';

        initCrowdIn('LizardByte', 'dockle');

        jest.advanceTimersByTime(0);
        jest.advanceTimersByTime(5000);

        expect(jest.getTimerCount()).toBe(0);
    });
});

describe('Crowdin fetch interceptor', () => {
    const CROWDIN_CDN = 'https://distributions.crowdin.net';
    const MIRROR = 'https://cdn.jsdelivr.net/gh/LizardByte/i18n@dist';

    beforeEach(() => {
        // Reset interceptor state so each test gets a fresh install
        delete globalThis._crowdinMirrorInstalled;

        // Install a controllable mock fetch
        globalThis.fetch = jest.fn().mockResolvedValue({ ok: true });

        // Minimal DOM + proxyTranslator stub so initCrowdIn callback doesn't crash
        globalThis.window.proxyTranslator = { init: jest.fn() };
        globalThis.i18nextify = {
            i18next: { use: jest.fn() },
            init: jest.fn(),
        };
        globalThis.document.body.innerHTML = '';

        jest.useFakeTimers();
    });

    afterEach(() => {
        jest.clearAllMocks();
        jest.useRealTimers();
        delete globalThis._crowdinMirrorInstalled;
        delete globalThis.window.proxyTranslator;
        delete globalThis.i18nextify;
    });

    it('should redirect Crowdin CDN fetch calls to the GitHub Pages mirror', async () => {
        // Save mock before initCrowdIn wraps globalThis.fetch
        const mockFetch = globalThis.fetch;

        initCrowdIn();
        jest.runAllTimers();

        const testUrl = `${CROWDIN_CDN}/458f881791aebba1d4dde491bw4/manifest.json`;
        await globalThis.fetch(testUrl);

        // The wrapper should have called the underlying mock with the mirrored URL.
        // The interceptor uses URL parsing, so the path is taken from parsed.pathname.
        expect(mockFetch).toHaveBeenCalled();
        const calledUrl = mockFetch.mock.calls[0][0];
        expect(calledUrl).toBe(`${MIRROR}/458f881791aebba1d4dde491bw4/manifest.json`);
    });

    it('should preserve query string when redirecting', async () => {
        const mockFetch = globalThis.fetch;

        initCrowdIn();
        jest.runAllTimers();

        const testUrl = `${CROWDIN_CDN}/458f881791aebba1d4dde491bw4/languages.json?timestamp=1234`;
        await globalThis.fetch(testUrl);

        const calledUrl = mockFetch.mock.calls[0][0];
        expect(calledUrl).toBe(`${MIRROR}/458f881791aebba1d4dde491bw4/languages.json?timestamp=1234`);
    });

    it('should not redirect non-Crowdin fetch calls', async () => {
        const mockFetch = globalThis.fetch;

        initCrowdIn();
        jest.runAllTimers();

        const externalUrl = 'https://example.com/data.json';
        await globalThis.fetch(externalUrl);

        const calledUrl = mockFetch.mock.calls[0][0];
        expect(calledUrl).toBe(externalUrl);
    });

    it('should not redirect a lookalike hostname (incomplete-URL-sanitisation guard)', async () => {
        // A URL whose hostname merely starts with the CDN hostname must NOT be
        // redirected – this is the exact bypass that CodeQL flags when using
        // startsWith() instead of exact hostname comparison.
        const mockFetch = globalThis.fetch;

        initCrowdIn();
        jest.runAllTimers();

        const lookalike = 'https://distributions.crowdin.net.evil.com/steal';
        await globalThis.fetch(lookalike);

        const calledUrl = mockFetch.mock.calls[0][0];
        expect(calledUrl).toBe(lookalike);
    });

    it('should install the interceptor only once (idempotent)', () => {
        initCrowdIn();
        const fetchAfterFirst = globalThis.fetch;
        jest.runAllTimers();

        // Calling initCrowdIn again must NOT wrap fetch a second time
        initCrowdIn();
        jest.runAllTimers();

        expect(globalThis.fetch).toBe(fetchAfterFirst);
    });

    it('should continue when fetch is unavailable', () => {
        delete globalThis.fetch;

        initCrowdIn();
        jest.runAllTimers();

        expect(globalThis.proxyTranslator.init).toHaveBeenCalled();
    });

    it('should pass non-string fetch inputs through unchanged', async () => {
        const mockFetch = globalThis.fetch;
        const requestLike = new URL('https://example.com/data.json');

        initCrowdIn();
        jest.runAllTimers();

        await globalThis.fetch(requestLike);

        const calledUrl = mockFetch.mock.calls[0][0];
        expect(calledUrl).toBe(requestLike);
    });

    it('should pass invalid URL strings through unchanged', async () => {
        const mockFetch = globalThis.fetch;
        const invalidUrl = 'not a valid absolute URL';

        initCrowdIn();
        jest.runAllTimers();

        await globalThis.fetch(invalidUrl);

        const calledUrl = mockFetch.mock.calls[0][0];
        expect(calledUrl).toBe(invalidUrl);
    });
});
