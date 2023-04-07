function createEagleChart() {
    console.log("Can I see globals from here");
    console.dir(scout);

    //let eagleChart = document.getElementById("eagleChart").getContext("2d");
    const data = {
        labels: ['Scout', 'Tenderfoot', 'Second Class', 'First Class', 'Star', 'Life', 'Eagle'],
        datasets: [{
          label: 'Projected',
          data: [
            ['2020-07-01', '2020-10-01'],
            ['2020-10-01', '2021-03-01'],
            ['2021-03-01', '2021-09-01'],
            ['2021-09-01', '2022-03-01'],
            ['2022-03-01', '2022-12-01'],
            ['2022-08-01', '2023-09-01'],
            ['2023-06-01', '2024-09-01'],
          ],
          backgroundColor: [
            'rgba(255, 26, 104, 0.2)',
            'rgba(54, 162, 235, 0.2)',
            'rgba(255, 206, 86, 0.2)',
            'rgba(75, 192, 192, 0.2)',
            'rgba(153, 102, 255, 0.2)',
            'rgba(255, 159, 64, 0.2)',
            'rgba(0, 0, 0, 0.2)'
          ],
          borderColor: [
            'rgba(255, 26, 104, 1)',
            'rgba(54, 162, 235, 1)',
            'rgba(255, 206, 86, 1)',
            'rgba(75, 192, 192, 1)',
            'rgba(153, 102, 255, 1)',
            'rgba(255, 159, 64, 1)',
            'rgba(0, 0, 0, 1)'
          ],
          borderWidth: 1,
          borderSkipped: false,
        },
        {
            label: 'Your Schedule',
            data: [
                ['2020-07-01', '2020-10-01'],
                ['2020-10-01', '2021-03-01'],
                ['2021-03-01', '2021-09-01'],
                ['2021-09-01', '2022-03-01'],
                ['2022-03-01', '2022-12-01'],
                ['2022-08-01', '2023-09-01'],
                ['2023-06-01', '2024-09-01'],
                ],
            backgroundColor: [
              'rgba(255, 26, 104, 0.2)',
              'rgba(54, 162, 235, 0.2)',
              'rgba(255, 206, 86, 0.2)',
              'rgba(75, 192, 192, 0.2)',
              'rgba(153, 102, 255, 0.2)',
              'rgba(255, 159, 64, 0.2)',
              'rgba(0, 0, 0, 0.2)'
            ],
            borderColor: [
              'rgba(255, 26, 104, 1)',
              'rgba(54, 162, 235, 1)',
              'rgba(255, 206, 86, 1)',
              'rgba(75, 192, 192, 1)',
              'rgba(153, 102, 255, 1)',
              'rgba(255, 159, 64, 1)',
              'rgba(0, 0, 0, 1)'
            ],
            borderWidth: 1,
            borderSkipped: false,
          }]
      };
  
      // config 
      const config = {
        type: 'bar',
        data,
        options: {
          plugins: {
            tooltip:{
                enabled: false
            }
          },
          indexAxis: 'y',  
          scales: {
            x: {
              min: '2020-07-01',
              offset: false,
              position: 'top',
              type: 'time',
                unit: 'year'  
            },
            y: {
              beginAtZero: true
            }
          }
        }
      };
  
      // render init block
      const myChart = new Chart(document.getElementById('eagleChart'), config);
  
      // Instantly assign Chart.js version
      const chartVersion = document.getElementById('chartVersion');
      chartVersion.innerText = Chart.version;

}
/*
const ctx = document.getElementById('eagleChart');

    new Chart(ctx, {
        type: 'bar',
        data: {
            labels: ['Red', 'Blue', 'Yellow', 'Green', 'Purple', 'Orange'],
            datasets: [{
            label: '# of Votes',
            data: [12, 19, 3, 5, 2, 3],
            borderWidth: 1
            }]
        },
        options: {
            scales: {
            y: {
                beginAtZero: true
            }
            }
        }
    });
----
const labels = Utils.months({count: 7});
const data = {
  labels: labels,
  datasets: [{
    label: 'My First Dataset',
    data: [65, 59, 80, 81, 56, 55, 40],
    fill: false,
    borderColor: 'rgb(75, 192, 192)',
    tension: 0.1
  }]
};

const config = {
    type: 'line',
    data: data,
};

*/