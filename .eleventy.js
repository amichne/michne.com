const Image = require("@11ty/eleventy-img");
const {DateTime} = require("luxon");
const syntaxHighlight = require("@11ty/eleventy-plugin-syntaxhighlight");
const markdownIt = require("markdown-it");
const markdownItAnchor = require("markdown-it-anchor");
const pluginTOC = require("eleventy-plugin-toc");
const kastFigures = require("./lib/kast-figures");

async function imageShortcode(src, alt, sizes = "100vw") {
    const metadata = await Image(src, {
        widths: [600, 1200, 1800],
        formats: ["webp", "jpeg"],
        outputDir: "./_site/img/",
        urlPath: "/img/"
    });

    const imageAttributes = {
        alt,
        sizes,
        loading: "lazy",
        decoding: "async",
    };

    return Image.generateHTML(metadata, imageAttributes);
}

module.exports = function (eleventyConfig) {
    eleventyConfig.addShortcode("kastFigure", name => {
        // Keep each figure in one HTML block when Markdown processes the post.
        return kastFigures[name]().replace(/\n\s*/g, "");
    });

    // Plugins
    eleventyConfig.addPlugin(syntaxHighlight);
    eleventyConfig.addPlugin(pluginTOC, {
        tags: ['h2', 'h3'],
        ul: true,
        flat: false
    });

    // Copy assets
    eleventyConfig.addPassthroughCopy("src/css");
    eleventyConfig.addPassthroughCopy("src/js");
    eleventyConfig.addPassthroughCopy("src/images");
    eleventyConfig.addPassthroughCopy("src/photos");
    eleventyConfig.addPassthroughCopy("src/posts/semantic-ratchet");
    eleventyConfig.addPassthroughCopy("src/posts/nobody-calls-this");
    eleventyConfig.addPassthroughCopy({".nojekyll": ".nojekyll"});

    // Date filter
    eleventyConfig.addFilter("readableDate", dateObj => {
        return DateTime.fromJSDate(dateObj, {zone: 'utc'}).toFormat("yyyy-MM-dd");
    });

    eleventyConfig.addFilter("isoDate", dateObj => {
        return DateTime.fromJSDate(dateObj, {zone: 'utc'}).toISODate();
    });

    eleventyConfig.addFilter("pageSection", url => {
        if (url.startsWith("/posts/")) return "notes";
        if (url.startsWith("/photos/")) return "photos";
        if (url.startsWith("/about/")) return "about";
        return "index";
    });

    // Random filter
    eleventyConfig.addFilter("random", array => {
        return array[Math.floor(Math.random() * array.length)];
    });

    // Aspect ratio filter
    eleventyConfig.addNunjucksAsyncFilter("getAspectClass", async function (imagePath, callback) {
        try {
            const metadata = await Image(imagePath, {
                widths: [1],
                formats: ["jpeg"],
                outputDir: "./_site/img/",
                dryRun: true
            });

            const img = metadata.jpeg[0];
            const ratio = img.width / img.height;

            let cssClass = "aspect-landscape";
            if (ratio < 0.7) {
                cssClass = "aspect-portrait";
            } else if (ratio >= 0.7 && ratio < 1.3) {
                cssClass = "aspect-square";
            } else if (ratio >= 1.3 && ratio < 1.8) {
                cssClass = "aspect-landscape";
            } else if (ratio >= 1.8) {
                cssClass = "aspect-panorama";
            }

            callback(null, cssClass);
        } catch (e) {
            callback(null, "aspect-landscape");
        }
    });
    // Image shortcode
    eleventyConfig.addNunjucksAsyncShortcode("image", imageShortcode);
    eleventyConfig.addNunjucksAsyncShortcode("siteLogo", async function () {
        const metadata = await Image("src/images/michne-mark.png", {
            widths: [44, 88],
            formats: ["webp", "png"],
            outputDir: "./_site/img/",
            urlPath: "/img/"
        });
        return Image.generateHTML(metadata, {
            alt: "",
            sizes: "44px",
            class: "brand-mark",
            decoding: "async"
        });
    });

    // Collections
    eleventyConfig.addCollection("posts", function (collectionApi) {
        return collectionApi.getFilteredByGlob("src/posts/*.md").reverse();
    });

    eleventyConfig.addCollection("photos", function (collectionApi) {
        return collectionApi.getFilteredByGlob("src/photos/*.md").reverse();
    });

    // Configure markdown-it with anchor plugin
    const markdownLib = markdownIt({ html: true })
        .use(markdownItAnchor, {
            permalink: markdownItAnchor.permalink.headerLink({
                safariReaderFix: true,
            }),
            level: [2, 3],
            slugify: (s) => s.toLowerCase()
                .replace(/[^\w\s-]/g, '')
                .replace(/\s+/g, '-')
        });

    eleventyConfig.setLibrary("md", markdownLib);

    return {
        dir: {
            input: "src",
            output: "_site",
            includes: "_includes",
            data: "_data"
        },
        markdownTemplateEngine: "njk",
        htmlTemplateEngine: "njk"
    };
}
