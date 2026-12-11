<?xml version="1.0" encoding="UTF-8"?>
<xsl:stylesheet version="1.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform">
  <xsl:output method="html" encoding="UTF-8"/>
  <xsl:template match="/rss/channel">
    <html lang="zh-CN">
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1"/>
        <title><xsl:value-of select="title"/> · RSS</title>
        <style>
          :root { font: 17px/1.65 system-ui, sans-serif; color-scheme: light dark; }
          body { margin: 0; padding: 3rem 1.25rem; }
          main { max-width: 44rem; margin-inline: auto; }
          h1 { margin: 0; font-size: clamp(2rem, 6vw, 3.5rem); line-height: 1.15; }
          a { color: inherit; text-underline-offset: .2em; }
          ol { list-style: none; padding: 0; }
          li { padding: .85rem 0; border-top: 1px solid; }
          small { display: block; }
        </style>
      </head>
      <body>
        <main>
          <h1><xsl:value-of select="title"/></h1>
          <p><xsl:value-of select="description"/></p>
          <p>复制此页地址到 RSS 阅读器即可订阅。<a href="{link}">返回网站</a></p>
          <xsl:if test="item">
            <h2>最新文章</h2>
            <ol>
              <xsl:for-each select="item">
                <li>
                  <a href="{link}"><xsl:value-of select="title"/></a>
                  <small><xsl:value-of select="pubDate"/></small>
                </li>
              </xsl:for-each>
            </ol>
          </xsl:if>
        </main>
      </body>
    </html>
  </xsl:template>
</xsl:stylesheet>
