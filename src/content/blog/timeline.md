---
title: prog lang time line
date: 2016-09-01
---

## [languages][lang]

An approximate and incomplete timeline of my experience with programming languages:

<div id="timeline"></div>

* visual basic
* c/c++
* pascal
* prolog
* assembly
* sql
* java
* c#
* lua
* javascript
* lisp
* haskell
* kotlin
* smalltalk

### future endeavors
* scala

## java
* intelliJ / eclipse
* weblogic / jboss/wildfly / websphere
* ejb / jpa / jdbc / jms
* spring / boot
* dropwizard
    * jetty
    * jersey
    * jackson
    * metrics
* hibernate / jooq
* guava
* lombok

### vcs
* cvs 
* svn 
* git
    * github

### build tools
* ant 
* maven 
* gradle

### testing
* junit / testng
* mokito
* cucumber - BDD

### CI / Agile
* jira
* sonar
* jenkins / bamboo
* nexus
* grafana -> graphite
* micrometer
* chef

### markup/down notation
* xml
* json
* markdown
* yaml

### android
* volley
* gson
* dagger

### javascript
* angularjs
* gulp / bower
* protractor 
* selenium-webdriver
* nvm / nodist - npm version manager
* npm - package manager
* node-js

## other
* liquibase

[lang]: https://exploringdata.github.io/vis/programming-languages-influence-network/

<script>
  {
    // Each row is a band, a language, its first month and its last. A row with no last month is still going.
    const rows = [
      ['1', 'Java', '2008-09'],
      ['2', 'C#', '2009-06', '2009-09'],
      ['2', 'C/C++', '2012-06', '2013-06'],
      ['2', 'Javascript', '2013-06', '2013-10'],
      ['2', 'Javascript', '2016-11', '2020-10'],
      ['2', 'C#', '2013-10', '2014-09'],
      ['2', 'VB', '2000-09', '2001-06'],
      ['2', 'Pascal', '2005-09', '2008-06'],
      ['3', 'Prolog', '2005-09', '2008-06'],
      ['3', 'asm', '2008-09', '2009-06'],
      ['3', 'Lua', '2012-04', '2013-08'],
      ['2', 'Haskell', '2016-02', '2016-04'],
      ['2', 'Kotlin', '2016-07'],
      ['3', 'Smalltalk', '2016-09', '2020-10'],
      ['3', 'Ruby', '2017-03', '2017-03'],
      ['2', 'C/C++', '2004-07', '2004-12'],
    ];
    const tint = { Java: '#8aab5f', Kotlin: '#749f2b', Javascript: '#cbad00', 'C#': '#2a8558', 'C/C++': '#a3b68d', VB: '#9ca099', Pascal: '#85976f', Prolog: '#6d8c40', asm: '#7e7238', Lua: '#647b47', Haskell: '#83af3e', Smalltalk: '#acafa9', Ruby: '#bd4238' };

    const month = (text) => Number(text.slice(0, 4)) * 12 + Number(text.slice(5)) - 1;
    const today = new Date();
    const now = today.getFullYear() * 12 + today.getMonth();
    const first = 2000 * 12;
    const last = (today.getFullYear() + 1) * 12;
    const share = (months) => (months / (last - first)) * 100 + '%';
    const add = (parent, tag, className) => {
      const made = document.createElement(tag);
      made.className = className;
      parent.append(made);
      return made;
    };

    const chart = add(document.getElementById('timeline'), 'figure', 'tl');
    const body = add(chart, 'div', 'tl-body');
    const axis = add(chart, 'div', 'tl-axis');
    const legend = add(chart, 'figcaption', 'tl-legend');

    for (let year = 2005; year * 12 < last; year += 5) {
      add(body, 'i', 'tl-tick').style.left = share(year * 12 - first);
      const label = add(axis, 'span', '');
      label.textContent = year;
      label.style.left = share(year * 12 - first);
    }
    for (const band of ['1', '2', '3']) {
      const group = add(body, 'div', 'tl-group');
      const lanes = [];
      for (const [, name, from, to] of rows.filter((row) => row[0] === band).sort((a, b) => month(a[2]) - month(b[2]))) {
        const start = month(from);
        const end = to ? month(to) : now;
        let lane = lanes.find((l) => l.end <= start);
        if (!lane) lanes.push((lane = { row: add(group, 'div', 'tl-lane') }));
        lane.end = end + 2;
        const bar = add(lane.row, 'span', 'tl-bar');
        bar.style.left = share(start - first);
        bar.style.width = share(end - start);
        bar.style.setProperty('--c', tint[name]);
        bar.title = `${name}, ${from.slice(0, 4)} to ${to ? to.slice(0, 4) : 'now'}`;
        add(bar, 'b', '').textContent = name;
      }
    }
    for (const [name, colour] of Object.entries(tint)) {
      const entry = add(legend, 'span', '');
      add(entry, 'i', '').style.background = colour;
      entry.append(name);
    }

    // A bar shows its name only when the name fits.
    const fit = () => {
      for (const name of chart.querySelectorAll('.tl-bar b')) name.style.visibility = name.offsetWidth <= name.parentNode.clientWidth ? '' : 'hidden';
    };
    fit();
    addEventListener('resize', fit);
    document.fonts.ready.then(fit);
  }
</script>
