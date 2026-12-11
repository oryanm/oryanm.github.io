---
title: prog lang time line
date: 2016-09-01
---

# prog lang time line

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

<script type="text/javascript" src="https://www.gstatic.com/charts/loader.js"></script>
<script type="text/javascript">
  google.charts.load('current', {'packages':['timeline']});
  google.charts.setOnLoadCallback(drawChart);
  function drawChart() {
    var container = document.getElementById('timeline');
    var chart = new google.visualization.Timeline(container);
    var dataTable = new google.visualization.DataTable();

    dataTable.addColumn({ type: 'string', id: 'Id' });
    dataTable.addColumn({ type: 'string', id: 'Name' });
    dataTable.addColumn({ type: 'date', id: 'Start' });
    dataTable.addColumn({ type: 'date', id: 'End' });
    dataTable.addRows([
      [ '1', 'Java', new Date('2008-09'), new Date() ],
      [ '2', 'C#', new Date('2009-06'), new Date('2009-09') ],
      [ '2', 'C/C++', new Date('2012-06'), new Date('2013-06') ],
      [ '2', 'Javascript', new Date('2013-06'), new Date('2013-10') ],
      [ '2', 'Javascript', new Date('2016-11'), new Date('2020-10') ],
      [ '2', 'C#', new Date('2013-10'), new Date('2014-09') ],
      [ '2', 'VB', new Date('2000-09'), new Date('2001-06') ],
      [ '2', 'Pascal', new Date('2005-09'), new Date('2008-06') ],
      [ '3', 'Prolog', new Date('2005-09'), new Date('2008-06') ],
      [ '3', 'asm', new Date('2008-09'), new Date('2009-06') ],
      [ '3', 'Lua', new Date('2012-04'), new Date('2013-08') ],
      [ '2', 'Haskell', new Date('2016-02'), new Date('2016-04') ],
      [ '2', 'Kotlin', new Date('2016-07'), new Date() ],
      [ '3', 'Smalltalk', new Date('2016-09'), new Date('2020-10') ],
      [ '3', 'Ruby', new Date('2017-03'), new Date('2017-03') ],
      [ '2', 'C/C++', new Date('2004-07'), new Date('2004-12') ],
    ]);
    var options = {
        timeline: { showRowLabels: false } ,
        height: 180,
    };

    chart.draw(dataTable, options);
  }
</script>