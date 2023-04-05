
function calculateEagleMBProgress() {
    const starRequiredMB = 4;
    const lifeRequiredMB = 7;
    const eagleRequiredMB = 14;


    /* count the number of list items that have an anchor tag with the class of bold. */
    let mbEagleReqCount = $("li a.bold").length;
    $("#eagle-mb-progress").val(mbEagleReqCount);
    console.log(mbEagleReqCount);

    const mbEaglePercentCompleted = Math.round(mbEagleReqCount / eagleRequiredMB * 100);
    $("#eagle-mb-percent-completed").val(mbEaglePercentCompleted+"%");
   let message = "";
   let messageAlertClass= "";

   if(mbEagleReqCount >= starRequiredMB) {
        message = "You have completed the Eagle Required Merit Badges for the STAR RANK. ("+starRequiredMB+" are required)";
        messageAlertClass = "alert-secondary";
        $("#eagle-mb-message").fadeIn("slow");
    } else {
        $("#eagle-mb-message").fadeOut("slow");
    }
    if(mbEagleReqCount >= lifeRequiredMB) {
        messageAlertClass = "alert-primary";
        message = "You have completed the Eagle Required Merit Badges for the LIFE RANK. ("+lifeRequiredMB+" are required)";
    }
    if(mbEagleReqCount == eagleRequiredMB) {
        messageAlertClass = "alert-success";
        message = "Congrations!  You have completed the Eagle Required Merit Badges. ("+eagleRequiredMB+" are required)";
    }
    $("#eagle-mb-message").removeClass("alert-primary").removeClass("alert-secondary").removeClass("alert-success");
    $("#eagle-mb-message").addClass(messageAlertClass);
    $("#eagle-mb-message").text(message);
    

}

$( document ).ready(function() {
    /* Set defaults.  Remove later */
    $("#birthday").val("2008-10-15");
    $('#rank option[value="1"]').attr("selected", "selected"); //Set Scout Rank
    $("#eagle-required-mbs").val("2");
    $("#other-mbs").val("3");
    calculateEagleMBProgress();

    /* calculateEagleMBProgress */
    $('#eagle-required-list a').click(function(e) {
        e.preventDefault();

        let items = ["i-item", "j-item", "l-item"];
        $.each(items, function( classNameIndex, classNameValue ) {
            //console.log( classNameIndex + ": " + classNameValue );
            if ($(e.target).hasClass(classNameValue)) {
                var currentClickedValue = $(e.target).text();
                //console.log("You just clicked on "+currentClickedValue);
                //console.log('yes, this is an i-time class, remove bold from all i-items before we begin');
                //console.log("Count number of i-items: "+$('a[class="i-item"]').length+$('a[class="i-item bold"]').length);
                $('.'+classNameValue).each(function(index,item) {
                    //console.log("OK. OK. OK.  Remove bold");
                    //console.log("ITEM COUNT INDEX: "+index);
                    //console.log("TEXT: "+$(item).text());
                    //console.log("DOSE IT HAVE THE bold CLASS: "+$(item).hasClass("bold"));
                    if ($(item).text() !== currentClickedValue) {
                        $(item).removeClass("bold");
                    }
                });
            }
        });
        
        $(this).toggleClass('bold');
        calculateEagleMBProgress();
    });


});
