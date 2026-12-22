'use strict';


// Reassign tooltip handler
// after every significant page render
//
N.wire.after('navigate.done', function reassign_tooltip_handler() {
  $('._tip').tooltip();
  $('._popover').popover({
    delay: { show: 500, hide: 100 }
  });
});
