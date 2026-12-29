# Text

Plain, <b>bold</b>, <i>italic</i>, <s>struck</s>, <u>underlined</u>, <code>code</code>, <s><i><b><u>all four</u></b></i></s>, <b><code>bold code</code></b> and a [link](https://example.com/a_b?c=1&d=2), a [<b>bold link</b>](https://example.com/).

<span color="red">red</span> <span color="blue_bg">on blue</span> <b><span color="purple">bold purple</span></b> [<span color="green">green link</span>](https://example.com/green) <b>bold with space </b>after

A line<br />another line in the same block<br /><br />and one after a gap

Escapes: \*stars\* \_under\_ \`ticks\` \[brackets\](x) \<b>tag\</b> \&amp; & 5 \< 6 > 4 \$5 and \$6 \~tilde\~ # hash \| pipe \\ backslash ==eq== \:smile\: \^caret

\- looks like a list

1\. looks like a number

\# looks like a heading

\> looks like a quote

--- looks like a rule

!\[looks\](like) an image

\[ \] looks like a box

Dash—em, en–dash, “curly” ‘quotes’, ellipsis…, emoji 👩‍👩‍👧 🇫🇷, 日本語, עברית

<p>
  Leading spaces, two  spaces inside, trailing spaces  
</p>

Tab	here

Inline math $e=mc^2$, a date <date start="2026-12-29" />, a time <date start="2026-12-29" end="2026-12-30" start-time="14:00" end-time="15:30" time-zone="Etc/GMT+7" />, a page <mention url="https://notion.example/1">Phosphoric test: every block</mention>.

https://example.com/bare-address

<p />

After an empty block

<p />

<p />

After two empty blocks

<p color="gray">
Gray paragraph
</p>

<p color="red_bg">
Paragraph on red
</p>

# Headings

# Heading 1

## Heading 2

### Heading 3

#### Heading 4

## Heading with <b>bold</b> and <code>code</code>

<h2 color="blue">
Blue heading
</h2>

<h3 color="yellow_bg">
Heading on yellow
</h3>

<toggle heading="h1">
Toggle heading 1

Inside toggle heading 1

- A bullet inside
  - Deeper
</toggle>

<toggle heading="h2">
Toggle heading 2

Inside toggle heading 2

- A bullet inside
  - Deeper
</toggle>

<toggle heading="h3">
Toggle heading 3

Inside toggle heading 3

- A bullet inside
  - Deeper
</toggle>

<toggle heading="h4">
Toggle heading 4

Inside toggle heading 4

- A bullet inside
  - Deeper
</toggle>

<toggle heading="h2" color="green_bg">
Colored toggle heading

Inside
</toggle>

<toggle heading="h3">
Empty toggle heading
</toggle>

# Lists

- One
  - Two
    - Three
      - Four
        - Five
    - Three again
- One again

Between lists

1. First
   1. First a
      1. First a i
   2. First b
2. Second

Between lists

- [ ] Open
  - [x] Done inside
  - [ ] Open inside
- [x] Done

Between lists

- Bullet
  1. Number inside
     - [x] Box inside
  2. Number two

1. Number right after a bullet

- [ ] Box right after a number

- Bullet right after a box

Between lists

<ul>
<li color="red">
Red bullet

- Plain inside
</li>
<li>
Plain bullet
</li>
</ul>

<ol>
<li color="blue_bg">
Number on blue
</li>
<li>
Plain number
</li>
</ol>

<todo checked="true" color="green">
Green box

- [ ] Plain box inside
</todo>

Between lists

<ul>
<li></li>
<li>
After an empty bullet
</li>
<li>
<b>Bold</b> start, then a line<br />break
</li>
<li>
Trailing space 
</li>
</ul>

# Blocks inside list items

- Picture under a bullet
  <image source="https://files.example/picture.png" />
- Picture with a caption, deeper
  - Two in
    <image source="https://files.example/picture.png">
    Two in
    </image>

    - Bullet after the picture
- Paragraph under a bullet
  <p>
  The paragraph
  </p>

  <p>
  Another
  </p>
- Code under a bullet
  ```javascript
  const a = 1

  - not a list
    indented
  ```
- Quote under a bullet
  > The quote
- Callout under a bullet
  <callout icon="💡" color="yellow_bg">
  The callout
  </callout>
- Toggle under a bullet
  <toggle>
  The toggle

  Inside it
  </toggle>
- Table under a bullet
  | a | b |
  | --- | --- |
  | c | d |
- Heading under a bullet
  ### The heading
- Rule under a bullet
  ---
- Equation under a bullet
  $$
  x^2
  $$
- Bookmark under a bullet
  <bookmark source="https://example.com" />
- Columns under a bullet
  <columns>
  <column>
  Left
  </column>
  <column>
  Right
  </column>
  </columns>

1. Number with a picture
   <image source="https://files.example/picture.png" />
2. Next number, still 2
3. Number with a paragraph
   <p>
   The paragraph
   </p>
4. Next number, still 4

- [ ] Box with a picture
  <image source="https://files.example/picture.png" />
- [x] Box with a paragraph
  <p>
  The paragraph
  </p>

- Everything at once
  <p>
  Paragraph
  </p>

  - Bullet
    <p>
    Paragraph two in
    </p>

    ```javascript
    code
    ```

  1. Number

  - [ ] Box

  <image source="https://files.example/picture.png">
  Picture
  </image>

  <p>
  Last
  </p>

# Indented paragraphs

<p>
Level 0

<p>
Level 1

<p>
Level 2

<p>
Level 3

Level 4
</p>
</p>
</p>

- Bullet in a paragraph
  - Deeper

<image source="https://files.example/picture.png">
Picture in a paragraph
</image>

```javascript
code in a paragraph
```
</p>

<p color="purple_bg">
Colored with children

Child
</p>

# Toggles

<toggle>
Toggle

Paragraph

- Bullet
  - Deeper

<toggle>
Toggle in a toggle

<toggle>
And another

At the bottom
</toggle>
</toggle>

<image source="https://files.example/picture.png">
In a toggle
</image>

```javascript
code in a toggle
```
</toggle>

<toggle color="orange">
Colored toggle

Inside
</toggle>

<toggle>
Empty toggle
</toggle>

<toggle>
<p />

Inside a toggle with no title
</toggle>

# Quotes

> Short quote

> A quote<br />of two lines

<quote>
Quote with children

Paragraph

- Bullet

> Quote in a quote
</quote>

<quote color="brown_bg">
Colored quote
</quote>

> Quote with <b>bold</b>

# Callouts

<callout icon="💡" color="yellow_bg">
Plain callout
</callout>

<callout icon="💡" color="gray_bg">
No icon
</callout>

<callout icon="💡" color="yellow_bg">
Callout with children

Paragraph

- Bullet
  - Deeper

- [x] Box

```javascript
code
```

<callout icon="🔥" color="red_bg">
Callout in a callout

Inside it
</callout>
</callout>

<callout icon="📌">
No color
</callout>

<callout icon="💡" color="yellow_bg">
Two<br />lines
</callout>

<callout icon="https://www.w3.org/assets/logos/w3c-2025/lockup/w3c-lockup.png" color="blue_bg">
Icon from an address
</callout>

<callout icon="💡" color="yellow_bg">
No title, only a child
</callout>

# Code and math

```javascript
const a = "<b>&amp;</b>"

	if (a) {
		return `x`
	}

```

```txt
No caption or language
```

```py
print("hi")
```

````markdown
```
fence inside
```
````

```mermaid
graph TD
  A --> B
```

```ts

```

$$
\int_0^1 x^2\,dx = \frac{1}{3}
$$

$$
a
\\ b
$$

# Tables

| Name | Count |
| --- | --- |
| Apples | 3 |
| Pears |  |

<table header-row="true" header-column="true">
<tr>
<td></td>
<td>
Q1
</td>
</tr>
<tr>
<td>
Sales
</td>
<td>
5
</td>
</tr>
</table>

<table>
<tr>
<td>
No
</td>
<td>
headers
</td>
</tr>
<tr>
<td>
at
</td>
<td>
all
</td>
</tr>
</table>

| <b>Bold</b> and <span color="red">red</span> | pipe \| here |
| --- | --- |
| two<br />lines | <code>code</code> |

# Media

<image source="https://files.example/picture.png" />

<image source="https://files.example/picture.png">
Uploaded picture, with a \*caption\*
</image>

![Picture from an address](https://www.w3.org/assets/logos/w3c-2025/lockup/w3c-lockup.png)

<video source="https://files.example/video.mp4">
Uploaded video
</video>

<video source="https://www.youtube.com/watch?v=aqz-KE-bpKQ">
YouTube video
</video>

<audio source="https://files.example/sound.mp3">
Uploaded sound
</audio>

<file source="https://files.example/file.txt">
Uploaded file
</file>

<pdf source="https://files.example/doc.pdf">
Uploaded PDF
</pdf>

<bookmark source="https://example.com">
Bookmark
</bookmark>

<embed source="https://example.com/embed">
Embed
</embed>

# Columns

<columns>
<column>
Left

- Bullet
  - Deeper

<image source="https://files.example/picture.png">
In a column
</image>
</column>
<column>
Right

<callout icon="💡" color="yellow_bg">
Callout in a column

Child
</callout>

<toggle>
Toggle in a column

Child
</toggle>
</column>
</columns>

<columns>
<column>
One
</column>
<column>
Two
</column>
<column>
Three
</column>
</columns>

# Special blocks

<table-of-contents color="gray" />

<unknown url="https://notion.example/2" alt="breadcrumb" />

---

---

<synced-block url="https://notion.example/3">
Synced paragraph

- Synced bullet
</synced-block>

<unknown url="https://notion.example/4" alt="alias" />

The last block of the page

<synced-block-reference url="https://notion.example/3">
Synced paragraph

- Synced bullet
</synced-block-reference>

<page url="https://notion.example/5">
A subpage
</page>

A paragraph after the subpage
