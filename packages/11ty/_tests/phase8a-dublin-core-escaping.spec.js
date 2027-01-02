import test from 'ava'
import dublinCoreFactory from '../_includes/components/head-tags/dublin-core.js'

test('Phase 8A dublin-core.js HTML-escapes quotes and angle brackets in metadata attributes', (t) => {
  const render = dublinCoreFactory({
    globalData: {
      publication: {
        contributor: [
          { first_name: 'Jane', last_name: 'O"Connor <Curator>', type: 'primary' }
        ],
        copyright: '© 2027 "Museum" & Press',
        description: { full: 'A study of <Form> & "Light"' },
        identifier: { isbn: '978-1-60606-000-0' },
        language: 'en',
        pub_date: '2027-01-01',
        publisher: [{ location: 'Los Angeles', name: 'Museum & "Gallery"' }],
        subject: [{ name: 'Art & <Design>' }],
        title: 'Arts & "Crafts": <Modern> Publishing'
      }
    }
  })

  const html = render({})
  t.true(html.includes('content="Arts &amp; &quot;Crafts&quot;: &lt;Modern&gt; Publishing"'))
  t.true(html.includes('content="A study of &lt;Form&gt; &amp; &quot;Light&quot;"'))
  t.true(html.includes('content="Jane O&quot;Connor &lt;Curator&gt;"'))
  t.true(html.includes('content="Art &amp; &lt;Design&gt;"'))
  t.false(html.includes('content="Arts & "Crafts"'))
})
