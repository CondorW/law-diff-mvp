var BasePage_submitElement = null;

function BasePage_OnPostBack(eventTarget, eventArgs) {
  BasePage_submitElement = window.document.getElementById(BasePage_UniqueIDToClientID(eventTarget));
  window.setTimeout(function() { BasePage_Reset(); }, 1000);
}

function BasePage_OnUnload() {
  BasePage_Reset();
}

function BasePage_Reset() {
  SmartPage_Context.Instance.ClearIsSubmitting();
  SmartPage_Context.Instance.HideStatusMessage();
  if (BasePage_submitElement != null && ! TypeUtility.IsUndefined(BasePage_submitElement.disabled)) {
    BasePage_submitElement.disabled = false;
  }
}

function BasePage_OpenPrintDialog() {
  print();
}

function BasePage_UniqueIDToClientID(uniqueID) {
  return uniqueID.replace(/\$/g, '_');
}

var BasePage_ResurrectionServiceUrl = null;

function BasePage_ResurrectOnLoad(hasSubmitted, isCached) {
  var isOldOpera = $.browser.opera && parseInt($.browser.version) < 17;
  if (hasSubmitted || isCached || isOldOpera) {
    BasePage_ResurrectOnDemand();
  }
}

function BasePage_ResurrectOnDemand() {
  if (BasePage_ResurrectionServiceUrl == null)
    return;

  var aspNetParams = {};
  aspNetParams['functionToken'] = '"' + window.document.getElementById('WxeFunctionToken').value + '"';

  $.ajax({
    async: true,
    type: "GET",
    contentType: "application/json; charset=utf-8",
    url: BasePage_ResurrectionServiceUrl + '/ResurrectOnDemand',
    data: aspNetParams,
    dataType: "json",
    cache: false,
    success: function(result, context, methodName) {
      data = result.d;
      if (!data.IsCurrent)
        BasePage_CreateNewFunctionToken();
    },
    error: function(err, context, methodName) {
      // NOP
    }
  });
}

function BasePage_CreateNewFunctionToken() {
  $.ajax({
    async: true,
    type: "GET",
    url: window.location,
    dataType: "html",
    cache: false,
    success: function(result, context, methodName) {
      var regex = new RegExp(
        '\<input type="hidden" name="WxeFunctionToken" id="WxeFunctionToken" value="([A-Fa-f0-9\-]*)" />');
      var token = result.match(regex)[1];
      var functionTokenField = window.document.getElementById('WxeFunctionToken');
      functionTokenField.value = token;
    },
    error: function(err, context, methodName) {
      // NOP
    }
  });
}

function BasePage_InjectDatePickers(pickerUrl, imageUrl) {

  $("input[type=text]").filter(function() { return this.name.match(/DateTextBox$/) != null; }).each(function() {

    var container = $(this).closest("div").get(0);
    var input = this;

    var template = $('<TD>' +
      '<A style="BORDER-TOP: medium none; BORDER-RIGHT: medium none; BORDER-BOTTOM: medium none; PADDING-BOTTOM: 0px; PADDING-TOP: 0px; PADDING-LEFT: 0px; BORDER-LEFT: medium none; PADDING-RIGHT: 0px; BACKGROUND-COLOR: transparent; cursor: pointer;" >' +
      '<IMG style="BORDER-LEFT-WIDTH: 0px; BORDER-RIGHT-WIDTH: 0px; BORDER-BOTTOM-WIDTH: 0px; BORDER-TOP-WIDTH: 0px" alt="Kalender öffnen" src="' +
      imageUrl +
      '"></A></TD>');
    $("a", template).click(function() {
      DatePicker_ShowDatePicker(
        this,
        container,
        input,
        pickerUrl,
        '150pt',
        '150pt');

      return true;
    });
    $(this).parent().after(template);
  });
}