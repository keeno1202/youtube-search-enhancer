window.YTSE = window.YTSE || {};

window.YTSE.selectors = {
  filterButtonMountCandidates: [
    "#end #buttons",
    "ytd-masthead #end",
    "#container.ytd-searchbox"
  ],
  searchPrimaryCandidates: [
    "ytd-two-column-search-results-renderer #primary",
    "ytd-search #primary"
  ],
  nativeResultsCandidates: [
    "ytd-two-column-search-results-renderer #primary ytd-section-list-renderer",
    "ytd-search ytd-section-list-renderer"
  ],
  channelActionCandidates: [
    "ytd-c4-tabbed-header-renderer #buttons",
    "ytd-channel-name + #buttons",
    "#buttons.ytd-c4-tabbed-header-renderer"
  ]
};
