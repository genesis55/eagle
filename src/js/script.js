let scout = {};
let scoutRank = ["No Rank", "Scout", "Tenderfoot", "Second Class", "First Class", "Star Scout", "Life Scout", "Eagle Scout"];


function countdownTimer(status) {
    if(status == "start") {

    } 
    if(status == "stop") {

    }
}
function getProgressData() {
    let progress = {eagleMB:"0", otherMB:"", rankIndex:"0", overall:0, rankWeighted:0, mbWeighted:0};
    progress.eagleMB = parseInt($("#eagle-mb").val());
    progress.otherMB = parseInt($("#other-mb").val());
    progress.rankIndex = parseInt($("#rank").val());
    progress.rankName = scoutRank[progress.rankIndex];
    $("#total-mb").val((parseInt(progress.eagleMB)+parseInt(progress.otherMB)));
    /* Calculate OVERALL progress 
     We will have two categories that are 50/50.  Rank is 50% on a progress scale while MB are simply x over the 21 required to get full MB credit 
     Let's divde the percentages for the ranks 
       (0) No Rank = 0%
       (1) Scout = 12.5%
       (2) Tenderfoot = 12.50%
       (3) Second Class = 12.5%
       (4) First Class = 12.5%
       (5) Star Scout =15%
       (6) Life Scout = 15%
       (7) Eagle Scout = 20%
       if rank 1 thru 4 equation is = index * 12.5;
       if rank 5 thru 6 = 4 * 12.5 + (index - 5) * 15;
       if rank 7  = 100;
    */
    let firstRanksWeight = 12.5;
    let scoutRankWeight = 15;
    let eagleRankWeight = 20;
    if(progress.rankIndex <=4){
        progress.rankWeighted = progress.rankIndex * firstRanksWeight;
    }
    if(progress.rankIndex >= 5 && progress.rankIndex <= 6){
        progress.rankWeighted = 4 * firstRanksWeight + (progress.rankIndex - 4) *scoutRankWeight;
    }
    if(progress.rankIndex == 7){
        progress.rankWeighted = 100;
    }
    console.log("progress.rankWeighted: "+progress.rankWeighted);

    /* Now calculate MB.  Simple 21+ is 100% x/21 */
    /* Only allow a max of 7 other MB */
    const requiredMB = 21;
    const requiredEagleMB = 14;
    let maxOtherMB = requiredMB - requiredEagleMB;
    let otherCalculatedMB = (progress.otherMB > maxOtherMB) ? maxOtherMB : progress.otherMB;
    progress.mbWeighted = (progress.eagleMB + otherCalculatedMB) / requiredMB * 100;
    if(progress.mbWeighted > 100) {
        progress.mbWeighted = 100;
    }

    /* Now set progress.overall to 50% mb + 50% rank */
    progress.overall = .5 * progress.mbWeighted + .5 * progress.rankWeighted;
    $("#overall-percent-completed").text("Overall: "+Math.round(progress.overall)+"%");
    
    return progress;
}

function getGradeData() {
    let grade = {level:"n/a", isValid:false, status:"normal", graduationYear:"" }; //grade.status can be ("normal", "to low for age", "to high for age")
    /* Check Grade */
    grade.level = $('#grade input:radio:checked').val();
    if(typeof grade.level !== "undefined" ) {
        grade.isValid = true;
        // Lets see if the age is set correctly.
        if(scout.age.isValid) {
            console.log("You are "+scout.age.years+" old and in the "+grade.level+" grade.  Does that make sense?");
            console.log("What is your age minus your grade should be 5 or 6");
            console.log(parseInt(scout.age.years))
            console.log(parseInt(grade.level));
            console.log("Age - Grade is: "+(parseInt(scout.age.years) - parseInt(grade.level)));
            let ageGradeDiff = parseInt(scout.age.years) - parseInt(grade.level);
            if(ageGradeDiff >= 8) {
                grade.status = "to low for age";
                grade.status.message = "Check to see if you have your checked the correct grade.  Your grade seems to low for your age.";
            }
            if(ageGradeDiff <= 4) {
                grade.status = "to high for age";
                grade.status.message = "Wow you must be really smart. Your grade seems to be too high for you age.  Check to see if you have checked the correct grade level.";
            }
            grade.graduationYear = "";
            console.log("Grade Status: "+grade.status);
        }
    }
    console.log(grade);

    return grade;
}

function getAgeData() {
    /* Get Age */
    let birthday = moment($("#birthday").val());
    let age = {years:0, months:0, isBirthday:"", isValid: false};

    if (birthday.isValid()) {
        let today = moment();
        let ageToday = moment.duration(today.diff(birthday));
        
        age.isValid = true;
        age.years = ageToday.years();
        age.months = ageToday.months();
        age.yearsLeft = 18 - age.years - 1;
        age.monthsLeft = 12 - age.months;
        age.isBirthday = (birthday.format("DD-MMMM") == today.format("DD-MMMM")) ? true : false;
        console.log(age.years);
        if(parseInt(age.years) > 9 && parseInt(age.years) < 100) {
            eighteenthBirthday = birthday.clone();
            eighteenthBirthday.add(18, "years");
            seventeenthBirthday = birthday.clone();
            seventeenthBirthday.add(17, "years");
            console.log("18 Birthday: "+eighteenthBirthday.format("YYYY/MM/DD"));
            console.log("17 Birthday: "+seventeenthBirthday.format("YYYY/MM/DD"));
            $('#countdown').countdown(seventeenthBirthday.format("YYYY/MM/DD"), function(event) {
                $(this).html(event.strftime('%m months %d days %H:%M:%S'));
            });
            console.log("Countdown");
            console.dir(countdown);
        
            $("#countdown").parent().show();
        } else {
            $("#countdown").parent().hide();
        }
    } else {
        $("#countdown").parent().hide();
    }
    return age;
}

function updateReportCard() {
    scout.age = getAgeData();
    scout.grade = getGradeData();
    scout.progress = getProgressData();

    /*if birtdate and grade are completed.  Add opening paragraph. 
        opening paragraph will state their age
    */
    let paragraph1 = "Enter your birthdate and current grade in the <strong>Your Data</strong> seciton to get started.";

    let grade = $('#grade input:radio:checked').val();
    console.log("Grade is "+grade);

    /* Paragraph 1 is about their age and grade */
    var birthday = moment($("#birthday").val());
    birthday.isValid(); // false
    birthday.invalidAt(); // 5 for seconds
    if(birthday.isValid() && scout.age.years > 8 && scout.age.years < 100) {
        paragraph1 = "You are "+scout.age.years+" years and "+scout.age.months+" months old.<br />";
        if(scout.age.years > 18) {
            paragraph1 += "You are now 18 and over and have aged out of the Eagle Scout Rank.  You won't be able to complete your Eagle Scout Rank if you haven't earned it already.  Those are the rules.<br />";
            $("#time-left").text("Times Up");
        } else {
            if(scout.age.years >= 17) {
                paragraph1 += "Since you are already 17 years old your 18th birthday will be coming up quickly.  You will need to plan efficiently to complete all the required tasks.";
                $("#time-left").text("Time Left: "+scout.age.monthsLeft+" months");
            } else {
                paragraph1 += "Keep working on your Rank and Eagle Required MB.";
                paragraph1 += "The max age for the Eagle Scout Rank is 18 years old.  You will want to plan to complete your Eagle Scout Requirements by your 17th birthday.  The national average to complete Eagle Scout Rank is 17.2 years old so this is a good age to plan and schedule your completion.  ";
                paragraph1 += "That means <strong>you only have "+(parseInt(scout.age.yearsLeft)-1)+" years and "+scout.age.monthsLeft+" months left</strong> so let's plan accordingly.<br />";
                paragraph1 += "Let's make a schedule according to the Line Graph in the <strong>Graph</strong> section.<br /><br />";
                $("#time-left").text("Time Left: "+(parseInt(scout.age.yearsLeft)-1)+" years and "+scout.age.monthsLeft+" months");
    
            }
        }
    } else {
        if(scout.age.years > 0 && scout.age.years < 9) {
            paragraph1 = 'You are a little to young for Scounts BSA.  You will want to first start at Cub Scouts.  You may find a Cub Scout Pack near you with at <a href="https://beascout.scouting.org/" target="_blank">beascout.scouting.org</a>.<br /><br />';

        } else {
            paragraph1 = "It looks like you have an invalid date.  Enter a correct date to get the calculator working.<br /><br />";
            paragraph1 += "<br />Date error code: "+birthday.invalidAt();
        }
    }

    $("#report-card-p1").html(paragraph1);
}

function calculateEagleMBProgress() {

    const starRequiredMB = 4;
    const lifeRequiredMB = 7;
    const eagleRequiredMB = 14;


    /* count the number of list items that have an anchor tag with the class of bold. */
    let mbEagleReqCount = $("li a.bold").length;
    $("#eagle-mb").val(mbEagleReqCount);

    const mbEaglePercentCompleted = Math.round(mbEagleReqCount / eagleRequiredMB * 100);
    $("#eagle-mb-percent-completed").text(mbEaglePercentCompleted+"%");

    let message = "";
    let messageAlertClass= "";

    if(mbEagleReqCount >= starRequiredMB) {
        if(mbEagleReqCount == starRequiredMB) {
            $("#eagle-mb-message").fadeOut("slow");
        }
        message = "You have completed the Eagle Required Merit Badges for the <strong>STAR RANK</strong>. ("+starRequiredMB+" are required)";
        messageAlertClass = "alert-secondary";
        $("#eagle-mb-message").fadeIn("slow");
    } else {
        $("#eagle-mb-message").fadeOut("slow");
    }
    if(mbEagleReqCount >= lifeRequiredMB) {
        if(mbEagleReqCount == lifeRequiredMB) {
            $("#eagle-mb-message").fadeOut("slow");
        }
        messageAlertClass = "alert-primary";
        message = "You have completed the Eagle Required Merit Badges for the <strong>LIFE RANK</strong>. ("+lifeRequiredMB+" are required)";
        $("#eagle-mb-message").fadeIn("slow");
    }
    if(mbEagleReqCount == eagleRequiredMB) {
        messageAlertClass = "alert-success";
        if(mbEagleReqCount == eagleRequiredMB) {
            $("#eagle-mb-message").fadeOut("slow");
        }
        message = "Congrations!  You have completed the <strong>Eagle Required Merit Badges</strong>. ("+eagleRequiredMB+" are required)";
        $("#eagle-mb-message").fadeIn("slow");
    }
    $("#eagle-mb-message").removeClass("alert-primary").removeClass("alert-secondary").removeClass("alert-success");
    $("#eagle-mb-message").addClass(messageAlertClass);
    $("#eagle-mb-message").html(message);
    

}

$( document ).ready(function() {
    /* Tooltips */
    //$( document ).tooltip();
    /* Set defaults.  Remove later */
    $("#birthday").val("2008-10-15");
    //$('#rank option[value="1"]').attr("selected", "selected"); //Set Scout Rank
    let today = moment();
    $("#birthday").max = moment().format();
    //$("#eagle-required-mbs").val("2");
    //$("#other-mbs").val("3");
    createEagleChart(); //External funcitons from eagle-chart.js
    let message = "Welcome to the Eagle Scout Calculator.  Answer the questions in <strong>Your Data</strong> and select your completed MB in the <strong>Eagle Required MB</strong> section."
    $("#eagle-mb-message").html(message);
    //calculateEagleMBProgress();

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
        updateReportCard();
    });

    /* calculateEagleMBProgress */
    $( ".target-your-data" ).change(function() {
        updateReportCard();
    });


});
