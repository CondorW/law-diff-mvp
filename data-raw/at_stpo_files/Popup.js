
/* legacy */
function LinkMarkup_ShowBgblInformation (sender, applicationType, searchableID, fundstelle, referenceDate) {
  return ris.popup.showBgblInformation (sender, applicationType, searchableID, fundstelle, referenceDate);
}

function LinkMarkup_ShowLandesnormenLgblInformation (sender, applicationType, normApplikation, fundstelle, referenceDate) {
  return ris.popup.showLgblInformation (sender, applicationType, normApplikation, fundstelle, referenceDate);
}
/* legacy end */

var ris = ris || {};
ris.popup = {
  lastDialog: null,
  dialogClass: 'documentLinkPopUp',
  selectedDocumentVersionClass: 'selectedDocumentVersion',
  currentDocumentVersionClass: 'currentDocumentVersion',
  iconOnlyLinkClass: 'iconOnlyLink',
  completeNormIcon: null,
  completeNormForReferenceDateIcon: null,
  linkIcon: null,
  bgblLinkServiceUrl: null,
  lgblLinkServiceUrl: null,

  showBgblInformation: function(sender, applicationType, searchableID, fundstelle, referenceDate) {
    this.closeDialog (this.lastDialog);
  
    if (fundstelle == null || this.bgblLinkServiceUrl == null)
      return true;
  
    var dialogID = 'BgblLinks_' + (searchableID || fundstelle).replace(/[^a-zA-Z0-9_]/ig, '_');
    var url = this.bgblLinkServiceUrl + '/GetBgblInformation';
    var params = {
      'applicationType': applicationType,
      'searchableID': searchableID,
      'fundstelle': fundstelle,
      'referenceDate': referenceDate
    };
  
    return this.showNormPublicationInformation($(sender), dialogID, url, params);
  },
  
  showLgblInformation: function (sender, applicationType, normApplikation, fundstelle, referenceDate) {
    this.closeDialog(this.lastDialog);
  
    if (fundstelle == null || this.lgblLinkServiceUrl == null)
      return true;
  
    var dialogID = 'LgblLinks_' + fundstelle.replace(/[^a-zA-Z0-9_]/ig, '_');
    var url = this.lgblLinkServiceUrl + '/GetLgblInformation';
    var params = {
      'applicationType': applicationType,
      'normApplikation': normApplikation,
      'fundstelle': fundstelle,
      'referenceDate': referenceDate
    };
  
    return this.showNormPublicationInformation($(sender), dialogID, url, params);
  },
  
  showDocumentVersionInformation: function (sender, popupId) {
    sender = $(sender);
    var that = this;
  
    var dialogDiv = this.getOrCreateDialogDiv ('documentVersionsDialog_' + popupId, function (dialogDiv) {
      // Skip span parents because these may be due to the text being highlighted.
      var dialogBody = sender.parent().closest(':not(span)').find ('[data-norm-popup="' + popupId + '"]');
      dialogDiv.append (dialogBody);
      dialogBody.removeClass ('ui-helper-hidden');

      var versionCount = dialogBody.find ('li').length;
      var currentVersionPresent = dialogBody.find ('li.currentDocumentVersion').length > 0;
      
      dialogDiv.dialog(
          {
            autoOpen: false,
            dialogClass: that.dialogClass,
            resizable: true,
            draggable: false,
            closeText: 'schließen',
            title: 'Alle Fassungen',
            close: function (){
              sender.focus();
            },
            width: '20em',
            height: Math.min (200, 25 + versionCount * 20 + (currentVersionPresent ? 15 : 0))
          });
    });
  
    this.openDialog (sender, dialogDiv);
    this.recalculateWidth (dialogDiv, 'li > span', 25);
  
    var selectedLink = dialogDiv.find ('.' + this.selectedDocumentVersionClass + ' a');
    if (selectedLink.length){
      var yOffset = selectedLink.position().top - dialogDiv.position().top - 50;
      if (yOffset > 0)
        dialogDiv.scrollTop (yOffset);
    }
  
    return false;
  },
  
  showNormPublicationInformation: function (sender, dialogID, url, params) {
    var dialogDiv = $('#' + dialogID);
    if (!dialogDiv.length) {
      var normPublicationInformation = this.callWebServiceSynchronously (url, params);
      if (normPublicationInformation != null)
      {
        dialogDiv = this.createNormPublicationLinkDialog (sender, dialogID, 'Konsolidierte Fassung', normPublicationInformation);
      }
    }
  
    var links = dialogDiv.parent().find ('a');
    
    if (dialogDiv.data ('hasNormPublicationInformation')) {
      this.openDialog (sender, dialogDiv);
      
      links.first().focus();
      return false;
    } else {
      return true;
    }
  },
  
  callWebServiceSynchronously: function (url, params) {
    var aspNetParams = {};
    for (var propertyName in params) {
      var parameter = params[propertyName];
      if (parameter != null)
        aspNetParams[propertyName] = '"' + parameter.replace('"', '\\"') + '"';
      else
        aspNetParams[propertyName] = null;
    }
  
    var data = null;
    $.ajax({
      async: false,
      type: "GET",
      contentType: "application/json; charset=utf-8",
      url: url,
      data: aspNetParams,
      dataType: "json",
      success: function(result, context, methodName) {
        data = result.d;
      },
      error: function(err, context, methodName) {
        // NOP
      }
    });
  
    return data;
  },
  
  createNormPublicationLinkDialog: function (anchor, dialogID, titleText, normPublicationInformation) {
    var dialogBody = this.buildNormPublicationInformationDialogBody (titleText, normPublicationInformation);
    var dialogDiv = $('<div />');
    dialogDiv.attr('id', dialogID);
    dialogDiv.append(dialogBody);
  
    dialogDiv.appendTo('body');
  
    var title = this.buildAnchor(anchor.attr('href'), true)
        .append(this.buildImage(this.linkIcon))
        .append(normPublicationInformation.DisplayName);
    if (normPublicationInformation.DisplayName.length > 50)
      title.attr('title', normPublicationInformation.DisplayName);
  
    dialogDiv.dialog(
        {
          autoOpen: false,
          dialogClass: this.dialogClass,
          resizable: true,
          draggable: false,
          closeText: 'schließen',
          title: title,
          close: function (){
            anchor.focus();
          },
          width: '50em',
          height: Math.min(200, 60 + normPublicationInformation.Normen.length * 20)
        });
  
    dialogDiv.data('hasNormPublicationInformation', normPublicationInformation.Normen.length > 0);
  
    return dialogDiv;
  },
  
  buildNormPublicationInformationDialogBody: function (titleText, normPublicationInformation) {
    var body = $('<div/>');
    var list = $('<ul/>');
    body.append($('<h2/>').append(titleText).append(':')).append(list);
    
    var that = this;
    $.each(normPublicationInformation.Normen,
        function() {
          var completeNormImage = that.buildImage (that.completeNormIcon, normPublicationInformation.CompleteNormToolTip);
          var completeNormLink = that.buildAnchor (this.CompleteNormUrl, true).addClass (that.iconOnlyLinkClass).append (completeNormImage);
  
          var completeNormForReferenceDateImage = that.buildImage (that.completeNormForReferenceDateIcon, normPublicationInformation.CompleteNormForReferenceDateToolTip);
          var completeNormForReferenceDateLink = that.buildAnchor (this.CompleteNormForReferenceDateUrl, true).addClass (that.iconOnlyLinkClass).append (completeNormForReferenceDateImage);
  
          var text = $('<span/>').append(this.DisplayName);
          if (this.DisplayName.length > 50)
            text.attr('title', this.DisplayName);
  
          var item = $('<li/>')
              .append(completeNormLink)
              .append(completeNormForReferenceDateLink)
              .append(text);
  
          list.append(item);
        });
    return body;
  },

  getOrCreateDialogDiv: function (id, contentBuilder){
    if (typeof contentBuilder != 'function')
      throw "Parameter 'contentBuilder' should be of type 'function'.";
    
    var dialogDiv = $('#' + id);
    if (dialogDiv.length == 0) {
      dialogDiv = $('<div />');
      dialogDiv.attr('id', id);
      dialogDiv.appendTo('body');

      contentBuilder (dialogDiv);
    }
    
    return dialogDiv;
  },

  openDialog: function (anchor, dialogDiv) {
    this.closeDialog (this.lastDialog);
  
    var anchorOffset = anchor.offset();
    var dialogLeft = Math.max(0, anchorOffset.left - $(document).scrollLeft());
    var dialogTop = Math.max(0, anchorOffset.top - $(document).scrollTop());
  
    dialogDiv.dialog('option', 'position', [dialogLeft, dialogTop]);
    dialogDiv.dialog('open');
    
    dialogDiv.focus();

    this.lastDialog = dialogDiv;
  },

  closeDialog: function (dialogDiv) {
    if (dialogDiv == null)
      return;
  
    dialogDiv.dialog('close');
  
    if (this.lastDialog == dialogDiv)
      this.lastDialog = null;
  },
  
  recalculateWidth: function (dialogDiv, type, paddingRight){
    var elements = dialogDiv.find (type);
    var title = dialogDiv.parent().find('.ui-dialog-title');

    var maxWidth = title.outerWidth();
    for(var i=0; i<elements.length; i++){
      var width = $(elements[i]).width();
      if (width > maxWidth)
        maxWidth = width;
    }
    
    var isScrollbarVisible = elements.length > 9;
    if (isScrollbarVisible)
      paddingRight += 20;
    
    dialogDiv.parent().width (maxWidth + paddingRight);
  },
  
  buildAnchor: function (url, openInNewTab) {
    var that = this;
    
    return $('<a/>')
        .attr ({ 'href': url, 'target': openInNewTab ? '_blank' : null })
        .click (function() {
          that.closeDialog (this.lastDialog);
        });
  },
  
  buildImage: function (imageSource, imageTitle){
    imageTitle = imageTitle || '';
    
    return $('<img/>').attr ({ 'src': imageSource, 'alt': imageTitle, 'title': imageTitle });
  }
};

if (window.location.hash && window.location.hash.toLowerCase() == '#allefassungen'){
  window.location.hash = '';
  
  window.addEventListener ('load', function(){
    document.querySelector ('a[onclick][href*="#alleFassungen"]').onclick();
  });
}